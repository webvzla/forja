// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Cuentas, datos en la nube e IA (todo a través de Supabase).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

import { IA_ACTIVA, SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import { BUCKET_ADJUNTOS } from './adjuntos';
import { Datos, limpiar } from './datos';
import { olvidarApodo } from './apodos';
import { olvidarArena } from './servidorArena';
import { esquemaMasNuevo, fusionarDatos } from './fusion';
import { esErrorEsquema, subirDatos, traerNovedades } from './subida';

export const nubeActiva = !!(SUPABASE_URL && SUPABASE_ANON_KEY);
// La IA necesita la nube (la clave de Gemini vive en el servidor) y que esté activada en config.ts.
export const iaActiva = nubeActiva && IA_ACTIVA;

// Una red que no contesta (wifi del gimnasio sin salida, metro…) no puede dejar una petición esperando para siempre: se corta y
// se reintenta más tarde. Leer y entrar, 20 s; subir datos o una captura, 60 s.
function conLimite(url: RequestInfo | URL, op: RequestInit = {}): Promise<Response> {
  const corte = new AbortController();
  const subida = !!op.method && !/^(GET|HEAD)$/i.test(op.method) && !String(url).includes('/auth/v1/');
  const t = setTimeout(() => corte.abort(), subida ? 60000 : 20000);
  if (op.signal?.aborted) corte.abort();
  op.signal?.addEventListener('abort', () => corte.abort(), { once: true });
  return fetch(url, { ...op, signal: corte.signal }).finally(() => clearTimeout(t));
}

// Dónde guarda supabase-js la sesión en este dispositivo (es su nombre por defecto: no cambiarlo o se cerrarían todas las sesiones).
const CLAVE_SESION = nubeActiva ? `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token` : '';

export const sb: SupabaseClient | null = nubeActiva
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { fetch: conLimite },
      auth: {
        storageKey: CLAVE_SESION,
        storage: AsyncStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: Platform.OS === 'web',
        // PKCE: los enlaces de recuperación traen un código de un solo uso, no la sesión en la URL.
        flowType: 'pkce',
      },
    })
  : null;

const SIN_CUENTA = 'mi-gym:sin-cuenta';
export const usarSinCuenta = (si: boolean) => (si ? AsyncStorage.setItem(SIN_CUENTA, '1') : AsyncStorage.removeItem(SIN_CUENTA));
export const eligioSinCuenta = async () => (await AsyncStorage.getItem(SIN_CUENTA)) === '1';

// Si la renovación de la sesión falla por la red, supabase-js guarda ese fallo un minuto y mientras tanto ni lo intenta: al volver la
// cobertura, los datos tardaban más de un minuto en subir. Los reintentos de aquí ya van espaciados, así que se olvida ese fallo (solo
// si fue de red: una sesión anulada sigue anulada). Es un campo interno de la librería: si cambiara de nombre, se volvería al minuto.
function olvidarFalloDeRed() {
  const auth = sb?.auth as unknown as { lastRefreshFailure?: { result?: { error?: { name?: string } } } | null } | undefined;
  if (auth?.lastRefreshFailure?.result?.error?.name === 'AuthRetryableFetchError') auth.lastRefreshFailure = null;
}

// El enlace «cambiar contraseña» del correo se resuelve al crear el cliente, quizá antes de que la app esté montada: se anota aquí
// y la app lo consulta al abrirse.
let delCorreo = false;
sb?.auth.onAuthStateChange((ev) => {
  if (ev === 'PASSWORD_RECOVERY') delCorreo = true;
});
export const vieneDelCorreo = () => delCorreo;

export async function usuarioActual(): Promise<User | null> {
  if (!sb) return null;
  olvidarFalloDeRed();
  const { data } = await sb.auth.getSession();
  return data.session?.user ?? null;
}

// Quién tiene la sesión iniciada en este dispositivo, SIN usar la red. `usuarioActual` renueva antes la sesión caducada (dura una
// hora) y sin cobertura tarda medio minuto en rendirse y contesta «nadie»: no sirve para abrir la app en un gimnasio sin red.
// Solo decide qué se enseña de lo que ya está en el dispositivo; el servidor sigue comprobando la sesión en cada petición.
export async function usuarioGuardado(): Promise<User | null> {
  if (!sb) return null;
  try {
    const s = JSON.parse((await AsyncStorage.getItem(CLAVE_SESION)) ?? 'null');
    return s?.refresh_token && typeof s.user?.id === 'string' ? (s.user as User) : null;
  } catch {
    return null;
  }
}

export function mensajeError(e: unknown) {
  const m = String((e as any)?.message ?? '');
  if (/invalid login/i.test(m)) return 'Email o contraseña incorrectos.';
  if (/already registered|already exists/i.test(m)) return 'Ya hay una cuenta con ese email. Entra con tu contraseña.';
  if (/not confirmed/i.test(m)) return 'Confirma tu email primero (mira también en spam).';
  if (/rate|too many|security purposes/i.test(m)) return 'Demasiados intentos. Espera unos minutos.';
  if (/password/i.test(m) && /\d/.test(m)) return 'La contraseña es demasiado corta o débil. Usa al menos 8 caracteres.';
  if (/captcha/i.test(m)) return 'No se pudo comprobar que eres una persona. Inténtalo de nuevo.';
  return 'No se pudo completar. Revisa tu conexión e inténtalo de nuevo.';
}

// Borra las capturas que la persona envió con sus opiniones y dice cuántas quedan (null = no se ha podido saber).
async function borrarCapturas(uid: string): Promise<number | null> {
  if (!sb) return null;
  const almacen = sb.storage.from(BUCKET_ADJUNTOS);
  const { data } = await almacen.list(uid, { limit: 100 });
  if (data?.length) await almacen.remove(data.map((x) => `${uid}/${x.name}`));
  const { data: quedan, error } = await sb.rpc('mis_adjuntos_usados');
  return error ? null : Number(quedan) || 0;
}

export type Borrado = 'hecho' | 'error' | { capturas: number };
// Las capturas se borran ANTES que la cuenta, mientras hay sesión para hacerlo. Si queda alguna no se
// sigue sin decirlo: decide la persona (`conCapturas`).
export async function borrarCuenta(conCapturas = false): Promise<Borrado> {
  const uid = (await usuarioActual())?.id;
  if (!sb || !uid) return 'error';
  const quedan = await borrarCapturas(uid).catch(() => null);
  if (quedan === null) return 'error';
  if (quedan && !conCapturas) return { capturas: quedan };
  const { error } = await sb.rpc('borrar_mi_cuenta');
  if (error) return 'error';
  await Promise.all([olvidarArena(uid), olvidarApodo(uid)]);
  await sb.auth.signOut({ scope: 'local' });
  return 'hecho';
}

// ---------- Datos ----------
// Qué versión de la nube tiene incorporada este dispositivo (`actualizado`). Si sigue igual, subir no necesita traer nada.
// `undefined` = no se sabe todavía (la primera subida trae y fusiona el documento entero).
let vista: string | null | undefined;
// Lo último que se leyó de la nube y aún no se ha subido ya fusionado: cada subida lo incorpora, pase lo que pase en la pantalla.
let porIncorporar: Datos | null = null;
let bloqueadoPorVersion = false; // la nube tiene datos de una versión más nueva de la app: no se sube nada hasta actualizar

export function olvidarSincronizacion() {
  vista = undefined;
  porIncorporar = null;
  bloqueadoPorVersion = false;
}

export async function cargarNube(uid: string): Promise<Datos | null | 'error'> {
  if (!sb) return 'error';
  olvidarSincronizacion();
  const { data, error } = await sb.from('datos_usuario').select('datos,actualizado').eq('user_id', uid).maybeSingle();
  if (error) return 'error';
  if (!data) return null;
  vista = (data.actualizado as string | null) ?? null;
  if (esquemaMasNuevo(data.datos)) {
    bloqueadoPorVersion = true; // datos de una versión más nueva: no se sube nada
    return data.datos as Datos;
  }
  porIncorporar = limpiar(data.datos) as Datos;
  return porIncorporar;
}

let temporizador: ReturnType<typeof setTimeout> | null = null;
let pendiente: { uid: string; d: Datos } | null = null;
let escribiendo = false;
export type EstadoNube = 'guardado' | 'guardando' | 'sin-conexion' | 'version-antigua';
let avisar: (e: EstadoNube) => void = () => {};
export const alCambiarEstado = (f: (e: EstadoNube) => void) => {
  avisar = f;
};

// Cuando al subir se descubre progreso de otro dispositivo, se avisa a la app para que lo incorpore.
let alFusionar: (d: Datos) => void = () => {};
export const alFusionarProgreso = (f: (d: Datos) => void) => {
  alFusionar = f;
};

// Si algo no se ha podido subir, se reintenta solo (a los 10 s, 20 s, 40 s… y como mucho cada 3 minutos) hasta conseguirlo: no hace
// falta otro cambio ni que el navegador avise de que ha vuelto la red.
let reintento: ReturnType<typeof setTimeout> | null = null;
let fallidos = 0;
function programarReintento() {
  if (reintento) clearTimeout(reintento);
  reintento = setTimeout(() => void volcar(), Math.min(180000, 10000 * 2 ** Math.min(fallidos++, 5)));
}

async function volcar() {
  if (!sb || !pendiente || escribiendo) return;
  escribiendo = true;
  if (reintento) clearTimeout(reintento);
  reintento = null;
  const { uid } = pendiente;
  // Lo último que se leyó de la nube se incorpora siempre antes de subir (la fusión no depende del orden).
  const d = porIncorporar ? fusionarDatos(pendiente.d, porIncorporar) : pendiente.d;
  pendiente = null;
  if (bloqueadoPorVersion) {
    avisar('version-antigua');
    return void (escribiendo = false);
  }
  avisar('guardando');
  // Antes de subir se fusiona el progreso con el de la nube y solo se escribe si nadie ha guardado entre medias
  // (ver subida.ts): un dispositivo con datos viejos, o dos guardando a la vez, no pisan el progreso de otro.
  let error: unknown = null;
  try {
    if ((await usuarioActual())?.id !== uid) throw new Error('Sin sesión válida'); // sin ella el servidor lo rechazaría todo
    const r = await subirDatos(sb, uid, d, 6, vista);
    if (r.cambio) alFusionar(r.datos);
    error = r.error;
    if (esErrorEsquema(r.error)) bloqueadoPorVersion = true;
    else if (!r.error) {
      vista = r.actualizado;
      porIncorporar = null;
    }
  } catch (e) {
    error = e; // fallo de red: se reintenta solo
  }
  escribiendo = false;
  avisar(bloqueadoPorVersion ? 'version-antigua' : error ? 'sin-conexion' : 'guardado');
  if (cerrada) pendiente = null;
  else if (error && !bloqueadoPorVersion) {
    if (!pendiente) pendiente = { uid, d };
    programarReintento();
  } else if (!error) {
    fallidos = 0;
    if (pendiente) volcar();
  }
}

// Trae lo que hicieron otros dispositivos (sin subir nada) y lo incorpora a la pantalla. Se llama al volver a la app,
// al recuperar la conexión y cada pocos minutos: así lo que registras en el móvil aparece en el ordenador sin tener que
// guardar nada allí. Devuelve true si había algo nuevo.
export async function sincronizarAhora(uid: string): Promise<boolean> {
  if (!sb || escribiendo || bloqueadoPorVersion || (await usuarioActual())?.id !== uid) return false;
  const r = await traerNovedades(sb, uid, vista);
  if (esErrorEsquema(r.error)) {
    bloqueadoPorVersion = true;
    avisar('version-antigua');
    return false;
  }
  if (r.error || !r.datos) return false;
  vista = r.actualizado;
  porIncorporar = r.datos;
  alFusionar(r.datos);
  return true;
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Sube ya lo pendiente (p. ej. justo antes de cerrar sesión). Devuelve true si la nube se ha quedado con todo; false si en
// `maximo` ms no ha dado tiempo o no hay conexión (lo pendiente sigue pendiente).
export async function volcarYa(maximo = 8000): Promise<boolean> {
  if (temporizador) {
    clearTimeout(temporizador);
    temporizador = null;
  }
  const fin = Date.now() + maximo;
  let intentado = false;
  while (Date.now() < fin) {
    if (!escribiendo) {
      if (!pendiente) return !bloqueadoPorVersion;
      if (intentado) return false; // ya se ha intentado y ha fallado
      intentado = true;
      void volcar();
    }
    await esperar(100);
  }
  return false;
}

// Cierra la sesión en ESTE dispositivo pase lo que pase con la red. `signOut()` de supabase-js no borra la sesión guardada si el
// servidor no contesta: la app enseñaba la pantalla de entrar, pero al recargar la cuenta seguía abierta.
let cerrada = false;
export async function cerrarSesion() {
  if (!sb) return;
  cerrada = true; // lo que quede a medio subir ya no se reintenta con esta sesión
  pendiente = null;
  if (reintento) clearTimeout(reintento);
  let tarde = false;
  const cierre = (async () => {
    const { error } = await sb.auth.signOut();
    if (error && !tarde) await sb.auth.signOut({ scope: 'local' });
  })().catch(() => {});
  await Promise.race([cierre, esperar(6000)]);
  tarde = true;
  await AsyncStorage.removeItem(CLAVE_SESION);
}

// Al volver la red o al volver a la app, lo pendiente se sube sin esperar al siguiente reintento.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  const yaMismo = () => {
    fallidos = 0;
    void volcar();
  };
  window.addEventListener('online', yaMismo);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && yaMismo());
}

export function guardarNube(uid: string, d: Datos) {
  cerrada = false;
  pendiente = { uid, d };
  if (temporizador) clearTimeout(temporizador);
  temporizador = setTimeout(volcar, 1500);
}

// ---------- IA ----------
export type ErrorIA = 'sin-ia' | 'limite' | 'sesion' | 'fallo';

export function textoErrorIA(e: ErrorIA) {
  return {
    'sin-ia': 'La IA necesita una cuenta y conexión a internet.',
    limite: 'Has llegado al límite de usos de IA de hoy. Mañana se renueva.',
    sesion: 'Tu sesión ha caducado. Vuelve a entrar.',
    fallo: 'La IA no ha podido responder. Inténtalo de nuevo.',
  }[e];
}

export async function pedirIA(prompt: string, opciones: { imagen?: { base64: string; tipo: string }; json?: boolean } = {}): Promise<string> {
  if (!sb || !(await usuarioActual())) throw 'sin-ia' as ErrorIA;
  const body: Record<string, unknown> = { prompt, json: !!opciones.json };
  if (opciones.imagen) {
    body.image = opciones.imagen.base64;
    body.mime = opciones.imagen.tipo;
  }
  const { data, error } = await sb.functions.invoke('ai', { body });
  if (error) {
    const estado = (error as any)?.context?.status;
    throw (estado === 429 ? 'limite' : estado === 401 ? 'sesion' : estado === 503 ? 'sin-ia' : 'fallo') as ErrorIA;
  }
  const texto = (data as any)?.text;
  if (!texto) throw 'fallo' as ErrorIA;
  return texto as string;
}

export function sacarJSON<T = any>(texto: string): T {
  const bloque = texto.match(/```(?:json)?\s*([\s\S]*?)```/);
  const t = bloque ? bloque[1] : texto;
  return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
}

export async function pedirJSON<T = any>(prompt: string, opciones: { imagen?: { base64: string; tipo: string } } = {}): Promise<T> {
  const p = `${prompt}\n\nResponde SOLO con un objeto JSON válido, sin texto adicional.`;
  try {
    return sacarJSON<T>(await pedirIA(p, { ...opciones, json: true }));
  } catch (e) {
    if (typeof e === 'string') throw e;
    return sacarJSON<T>(await pedirIA(p, { ...opciones, json: true })); // un reintento si el JSON vino roto
  }
}
