// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { DiaMenu, Ingrediente, Preferencias } from './alimentos';

export type Ejercicio = { id: string; nombre: string; series: number; reps: number; repsMax?: number; descanso?: number };
export type Rutina = {
  id: string;
  nombre: string;
  ejercicios: Ejercicio[];
  deCoach?: boolean;
  personalizada?: boolean; // una rutina del coach que has editado tú: la revisión y los cambios de dificultad no la tocan
  ejemplo?: boolean;
  dia?: number; // 0 = lunes
};

export type Objetivo = 'grasa' | 'musculo' | 'fuerza' | 'mantener';
export type Nivel = 'principiante' | 'intermedio' | 'avanzado';
export type Equipo = 'gym' | 'mancuernas' | 'casa';
export type Enfasis = 'ninguno' | 'pecho' | 'espalda' | 'pierna' | 'gluteo' | 'brazos' | 'abdomen';
export type Perfil = {
  sexo: 'h' | 'm';
  edad: number;
  altura: number;
  peso: number;
  objetivo: Objetivo;
  objetivo2?: Objetivo | null; // segundo objetivo opcional (ej. músculo + fuerza)
  dias: number;
  diasSemana: number[]; // 0 = lunes
  descargaHasta?: number | null;
  nivel: Nivel; // experiencia deportiva (tu propia valoración)
  dificultad?: Nivel; // exigencia del entrenamiento que eliges; independiente de `nivel` (ver `dificultadDe`)
  dificultadConfirmada?: boolean; // true cuando la has elegido tú (si no, es solo un punto de partida y se te pregunta antes de rehacer el plan)
  equipo: Equipo;
  enfasis: Enfasis | Enfasis[]; // antes era una sola zona; ahora hasta 3
  ajusteKcal: number;
  ultimaRevision: number | null;
};
export type Comida = { id: string; nombre: string; proteina: number; kcal: number };

export type SerieActiva = { peso: string; reps: string; hecha: boolean };
export type EjercicioActivo = { nombre: string; objetivo: number; repsMax?: number; descanso?: number; series: SerieActiva[] };
export type Activo = {
  rutinaNombre: string;
  inicio: number;
  finDescanso: number | null;
  descarga?: boolean;
  ligero?: boolean; // día flojo (dormiste mal / poca energía): se entrena como descarga
  ejercicios: EjercicioActivo[];
};

export type SerieGuardada = { peso: number; reps: number };
export type Sesion = {
  id: string;
  rutinaNombre: string;
  fecha: number;
  minutos: number;
  descarga?: boolean;
  ejercicios: { nombre: string; series: SerieGuardada[] }[];
  // Opcional: cómo te sentó el entreno. Solo vive en tu cuenta (no se comparte) y solo sirve para orientarte.
  sensacion?: Sensacion;
  dolor?: boolean; // «me dolió algo»
  permiso?: number; // momento del consentimiento bajo el que se respondió (ver consentimientos.ts)
};
export type Sensacion = 'facil' | 'bien' | 'duro';

export type Datos = {
  rutinas: Rutina[];
  sesiones: Sesion[]; // la más reciente primero
  activo: Activo | null;
  descanso: number; // segundos
  perfil: Perfil | null;
  pesos: { fecha: number; max: number }[]; // peso corporal, del más antiguo al más nuevo
  comida: Record<string, Comida[]>; // por día, AAAA-MM-DD
  despensa: Stock[];
  recetasHechas: RecetaHecha[]; // la más reciente primero
  sobras: Sobra[];
  misAlimentos: Ingrediente[];
  preferencias: Preferencias;
  menu: DiaMenu[] | null;
  agua: Record<string, number>; // ml por día
  medidas: Record<string, { fecha: number; max: number }[]>; // cm por zona
  animo: Record<string, { sueno: Nivel3; energia: Nivel3 }>; // cómo te sientes, por día
  precios: Record<string, { euros: number; cantidad: number; fecha: number }>; // último precio pagado por alimento
  voz: boolean; // coach por voz durante el entreno
  medallasVistas: string[];
  // Misiones del día que has omitido o marcado a mano, por día (AAAA-MM-DD). Solo se guardan los
  // últimos 14 días. El resto (entreno, proteína…) se deduce de tus datos y no se guarda.
  misiones?: { omitidas: Record<string, string[]>; hechas: Record<string, string[]> };
  ajustes?: {
    apariencia?: import('./tema').Apariencia; // se sincroniza con la cuenta
    inicio?: { ocultas: string[] };
    arena?: import('./competicion').PreferenciasArena;
    xp?: import('./xp').LibroXp; // semanas ya cerradas para el XP (no se recalculan)
    // Recomendaciones de dificultad: cuándo cambiaste por última vez y hasta cuándo has pedido no verlas.
    dificultad?: { cambio?: number; silenciarHasta?: number };
    // Marcas de cambio y lápidas para fusionar los datos entre dispositivos sin perder nada (ver fusion.ts).
    sync?: import('./fusion').LibroSync;
    // Decisiones de consentimiento opcionales y revocables (ver consentimientos.ts).
    consentimientos?: { sensaciones?: { valor: boolean; v: number; ts: number; retirado?: number } };
  };
};

// Dificultad del entrenamiento. Independiente del nivel físico: cambiar una no cambia la otra.
// Punto de partida cuando nunca has elegido dificultad: igual que tu nivel físico, salvo «avanzado», que empieza en Media:
// nadie recibe «Exigente» sin elegirla. Así quien ya tenía plan antes de existir la dificultad lo conserva igual.
export const dificultadPorDefecto = (nivel: Nivel): Nivel => (nivel === 'avanzado' ? 'intermedio' : nivel);
export const dificultadDe = (p: Pick<Perfil, 'nivel' | 'dificultad'>): Nivel => p.dificultad ?? dificultadPorDefecto(p.nivel);

export type Nivel3 = 0 | 1 | 2; // 0 mal · 1 regular · 2 bien

export type Sobra = { id: string; titulo: string; raciones: number; proteina: number; kcal: number; fecha: number };
export type Stock = { ing: string; cantidad: number; caduca?: string };
export type RecetaHecha = { id: string; titulo: string; ids: string[]; variante: number; fecha: number };

// Zonas a priorizar (acepta el formato antiguo de una sola zona).
export const zonas = (p: { enfasis?: Enfasis | Enfasis[] } | null | undefined): Enfasis[] =>
  (Array.isArray(p?.enfasis) ? p!.enfasis : p?.enfasis ? [p.enfasis] : []).filter((z) => z !== 'ninguno');

export function claveDia(t = Date.now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const CLAVE = 'mi-gym:v1';

export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const ej = (nombre: string, series: number, reps: number): Ejercicio => ({
  id: nuevoId(),
  nombre,
  series,
  reps,
});

export const datosIniciales = (): Datos => ({
  rutinas: [
    {
      id: nuevoId(),
      ejemplo: true,
      nombre: 'Empuje',
      ejercicios: [
        ej('Press de banca', 4, 8),
        ej('Press militar', 3, 10),
        ej('Press inclinado con mancuernas', 3, 10),
        ej('Extensión de tríceps', 3, 12),
      ],
    },
    {
      id: nuevoId(),
      ejemplo: true,
      nombre: 'Tirón',
      ejercicios: [
        ej('Dominadas', 4, 8),
        ej('Remo con barra', 4, 10),
        ej('Jalón al pecho', 3, 12),
        ej('Curl de bíceps', 3, 12),
      ],
    },
    {
      id: nuevoId(),
      ejemplo: true,
      nombre: 'Pierna',
      ejercicios: [
        ej('Sentadilla', 4, 8),
        ej('Peso muerto rumano', 3, 10),
        ej('Prensa', 3, 12),
        ej('Elevación de gemelos', 4, 15),
      ],
    },
  ],
  sesiones: [],
  activo: null,
  descanso: 90,
  perfil: null,
  pesos: [],
  comida: {},
  despensa: [],
  recetasHechas: [],
  sobras: [],
  misAlimentos: [],
  preferencias: { dieta: 'todo', grupos: [], noGusta: [] },
  menu: null,
  agua: {},
  medidas: {},
  animo: {},
  precios: {},
  voz: false,
  medallasVistas: [],
});

// Primera vez que se abre la beta en este dispositivo: antes de que la beta escriba nada, se guarda una copia EXACTA de lo que
// había (clave aparte, no se toca nunca más) y se anota para dar la bienvenida una sola vez.
const COPIA_PREVIA = `${CLAVE}:copia-pre-beta`;
const MARCA_BETA = 'mi-gym:beta-v1';
const DUENO_PREVIA = `${COPIA_PREVIA}:dueno`;
const leerClave = (k: string): Promise<string | null> => AsyncStorage.getItem(k).catch(() => null);
// En un móvil que usan varias personas, cada copia va a nombre de su cuenta. Mientras no haya entrado nadie, a quien use el dispositivo.
export async function copiaPreBeta(uid: string | null = null): Promise<string | null> {
  const dueno = await leerClave(DUENO_PREVIA);
  return !dueno || dueno === uid ? leerClave(COPIA_PREVIA) : null;
}
// Al entrar con una cuenta se anota de quién es la copia: de esa cuenta, si comparten algún entreno o rutina; si no, de otra persona.
// Una copia sin entrenos ni rutinas no se puede comparar: vale que el dispositivo ya fuera de esa cuenta (`yaEra`).
export async function anotarDuenoPrevia(uid: string, d: Datos, yaEra: boolean) {
  if (await leerClave(DUENO_PREVIA)) return;
  const copia = await leerClave(COPIA_PREVIA);
  if (!copia) return;
  let suya = false;
  try {
    const x = limpiar(JSON.parse(copia));
    const ids = new Set([...d.sesiones, ...d.rutinas].map((y) => y.id));
    const suyos = [...(x.sesiones ?? []), ...(x.rutinas ?? [])];
    suya = suyos.length ? suyos.some((y) => ids.has(y.id)) : yaEra;
  } catch {
    /* no se entiende: no se le enseña a nadie más */
  }
  await AsyncStorage.setItem(DUENO_PREVIA, suya ? uid : 'otra-persona').catch(() => {});
}
// Al borrar la cuenta (solo si la copia es suya).
export async function olvidarCopiaPreBeta(uid: string) {
  if ((await leerClave(DUENO_PREVIA)) !== uid) return;
  for (const k of [COPIA_PREVIA, DUENO_PREVIA]) await AsyncStorage.removeItem(k).catch(() => {});
}

// Datos que había en el dispositivo y no eran de la cuenta que entró: se apartan aquí y se pregunta si importarlos.
const APARTADOS = `${CLAVE}:otra-cuenta`;
export const datosApartados = () => leerClave(APARTADOS);
export const apartarDatos = (d: Datos): Promise<void> => AsyncStorage.setItem(APARTADOS, JSON.stringify(d)).catch(() => {});
export const olvidarApartados = (): Promise<void> => AsyncStorage.removeItem(APARTADOS).catch(() => {});
export async function bienvenidaBeta(): Promise<{ conDatos: boolean } | null> {
  try {
    const m = JSON.parse((await AsyncStorage.getItem(MARCA_BETA)) ?? 'null');
    return m && m.visto === false ? { conDatos: !!m.conDatos } : null;
  } catch {
    return null;
  }
}
export const marcarBienvenidaVista = async () => {
  try {
    const m = JSON.parse((await AsyncStorage.getItem(MARCA_BETA)) ?? 'null') ?? {};
    await AsyncStorage.setItem(MARCA_BETA, JSON.stringify({ ...m, visto: true }));
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
};

// ---------- Datos que pueden venir mal (copia restaurada, nube, almacenamiento del navegador) ----------
// Cada campo se deja TAL CUAL si está bien (la misma referencia: la fusión entre dispositivos compara el contenido), se corrige si
// se puede y, si no, se quita. Lo que esta versión no conoce se conserva.
type Obj = Record<string, unknown>;
type Limpieza = (x: unknown) => unknown; // undefined = no sirve
const esObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const esNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const esTexto = (x: unknown): x is string => typeof x === 'string';
const esFecha = (x: unknown): x is number => esNum(x) && Math.abs(x) <= 8.64e15; // fuera de aquí no hay fecha posible

const fijar = (o: Obj, cambios: Obj): Obj => {
  if (Object.keys(cambios).every((k) => o[k] === cambios[k])) return o;
  return Object.fromEntries(Object.entries({ ...o, ...cambios }).filter(([, v]) => v !== undefined));
};
const lista = (x: unknown, f: (e: unknown, i: number) => unknown): unknown[] | undefined => {
  if (!Array.isArray(x)) return undefined;
  const r = x.map(f).filter((e) => e !== undefined);
  return r.length === x.length && r.every((e, i) => e === x[i]) ? x : r;
};
const mapa = (x: unknown, f: Limpieza): Obj | undefined => (esObj(x) ? fijar(x, Object.fromEntries(Object.entries(x).map(([k, v]) => [k, f(v)]))) : undefined);
const campos = (x: unknown, tabla: Record<string, Limpieza>): Obj | undefined => // solo los que estén: un documento antiguo no los tiene todos
  esObj(x) ? fijar(x, Object.fromEntries(Object.keys(tabla).filter((k) => x[k] !== undefined).map((k) => [k, tabla[k](x[k])]))) : undefined;

const num = (x: unknown, si = 0) => (esNum(x) ? x : si);
const nums = (o: Obj, ...claves: string[]) => Object.fromEntries(claves.map((k) => [k, num(o[k])]));
const texto = (x: unknown) => (esTexto(x) ? x : undefined);
const textos = (x: unknown) => lista(x, texto);
const opcional = (ok: (x: unknown) => boolean): Limpieza => (x) => (x === null || ok(x) ? x : undefined);
const uno = <T,>(opciones: readonly T[], si: T): Limpieza => (x) => (opciones.includes(x as T) ? x : si);
const conId = (o: Obj, si: string) => ((esTexto(o.id) && o.id) || esNum(o.id) ? o.id : `sin-id-${si}`); // siempre el mismo: no se duplica al sincronizar
const medicion: Limpieza = (x) => (esObj(x) && esFecha(x.fecha) && esNum(x.max) ? x : undefined);
const mediciones: Limpieza = (x) => lista(x, medicion);

const serie: Limpieza = (x) => (esObj(x) ? fijar(x, nums(x, 'peso', 'reps')) : undefined);
const rutina = (x: unknown, i: number) => {
  if (!esObj(x) || !Array.isArray(x.ejercicios)) return undefined;
  const ejercicios = lista(x.ejercicios, (e, j) =>
    esObj(e) && esTexto(e.nombre)
      ? fijar(campos(e, { repsMax: opcional(esNum), descanso: opcional(esNum) })!, {
          id: conId(e, `${j}-${e.nombre}`), series: esNum(e.series) && e.series >= 1 ? Math.min(e.series, 100) : 3, reps: num(e.reps, 10),
        })
      : undefined,
  )!;
  if (x.ejercicios.length && !ejercicios.length) return undefined;
  const nombre = texto(x.nombre) ?? 'Rutina';
  return fijar(campos(x, { dia: uno<unknown>([0, 1, 2, 3, 4, 5, 6], undefined) })!, { id: conId(x, `${i}-${nombre}`), nombre, ejercicios });
};
const sesion: Limpieza = (x) =>
  esObj(x) && esFecha(x.fecha) && Array.isArray(x.ejercicios)
    ? fijar(x, {
        id: conId(x, String(x.fecha)),
        rutinaNombre: texto(x.rutinaNombre) ?? 'Entreno',
        minutos: num(x.minutos),
        ejercicios: lista(x.ejercicios, (e) => (esObj(e) && esTexto(e.nombre) && Array.isArray(e.series) ? fijar(e, { series: lista(e.series, serie) }) : undefined)),
      })
    : undefined;
const activo: Limpieza = (x) => {
  if (!esObj(x) || !esFecha(x.inicio)) return null;
  const ejercicios = lista(x.ejercicios, (e) =>
    esObj(e) && esTexto(e.nombre) && Array.isArray(e.series)
      ? fijar(campos(e, { repsMax: opcional(esNum), descanso: opcional(esNum) })!, {
          objetivo: num(e.objetivo, 10),
          series: lista(e.series, (s) => (esObj(s) ? fijar(s, { peso: String(s.peso ?? ''), reps: String(s.reps ?? ''), hecha: s.hecha === true }) : undefined)),
        })
      : undefined,
  );
  return ejercicios?.length ? fijar(x, { rutinaNombre: texto(x.rutinaNombre) ?? 'Entreno', finDescanso: esNum(x.finDescanso) ? x.finDescanso : null, ejercicios }) : null;
};

const NIVELES: Nivel[] = ['principiante', 'intermedio', 'avanzado'];
const OBJETIVOS: Objetivo[] = ['grasa', 'musculo', 'fuerza', 'mantener'];
const ZONAS: Enfasis[] = ['ninguno', 'pecho', 'espalda', 'pierna', 'gluteo', 'brazos', 'abdomen'];
// Sin edad, altura, peso o sexo no se puede calcular nada: es mejor volver a preguntarlos que inventarlos.
const perfil: Limpieza = (x) => {
  if (!esObj(x) || ![x.edad, x.altura, x.peso].every((n) => esNum(n) && n > 0) || (x.sexo !== 'h' && x.sexo !== 'm')) return null;
  const diasSemana = lista(x.diasSemana, (n) => ([0, 1, 2, 3, 4, 5, 6].includes(n as number) ? n : undefined)) ?? [];
  const posible = (n: unknown) => [2, 3, 4, 5, 6].includes(n as number);
  return fijar(
    campos(x, {
      objetivo2: opcional((o) => OBJETIVOS.includes(o as Objetivo)), dificultad: uno<unknown>(NIVELES, undefined), descargaHasta: opcional(esNum),
      enfasis: (z) => (Array.isArray(z) ? lista(z, uno<unknown>(ZONAS, undefined)) : uno(ZONAS, 'ninguno')(z)),
    })!,
    {
      objetivo: uno(OBJETIVOS, 'mantener')(x.objetivo), nivel: uno(NIVELES, 'principiante')(x.nivel), equipo: uno<Equipo>(['gym', 'mancuernas', 'casa'], 'gym')(x.equipo),
      dias: posible(x.dias) ? x.dias : posible(diasSemana.length) ? diasSemana.length : 3, diasSemana,
      ajusteKcal: num(x.ajusteKcal), ultimaRevision: esNum(x.ultimaRevision) ? x.ultimaRevision : null,
    },
  );
};
const alimento: Limpieza = (x) =>
  esObj(x) && esTexto(x.id) && esTexto(x.nombre)
    ? fijar(x, {
        ...nums(x, 'p', 'kcal', 'h', 'g', 'compra'), unidad: uno(['g', 'ml', 'ud'], 'g')(x.unidad), tipo: texto(x.tipo) ?? 'otro',
        por: esNum(x.por) && x.por > 0 ? x.por : x.unidad === 'ud' ? 1 : 100, claves: textos(x.claves) ?? [x.nombre.toLowerCase()],
      })
    : undefined;
// El menú se vuelve a crear con un toque: si algo no cuadra se quita entero, porque sus comidas se marcan por posición.
const menuValido = (x: unknown) =>
  Array.isArray(x) && x.every((m) => esObj(m) && Array.isArray(m.comidas) && m.comidas.every((y) => esObj(y) && esTexto(y.titulo) && Array.isArray(y.ids) && y.ids.every(esTexto) && Array.isArray(y.lineas) && y.lineas.every((l) => esObj(l) && esTexto(l.ing) && esNum(l.cantidad))));

const CAMPOS: Record<string, Limpieza> = {
  rutinas: (x) => lista(x, rutina),
  sesiones: (x) => lista(x, sesion),
  activo: (x) => activo(x),
  descanso: (x) => (esNum(x) && x >= 0 ? x : undefined),
  perfil: (x) => perfil(x),
  pesos: mediciones,
  comida: (x) => mapa(x, (dia) => lista(dia, (y, i) => (esObj(y) ? fijar(y, { id: conId(y, `${i}-${y.nombre}`), nombre: texto(y.nombre) ?? 'Comida', ...nums(y, 'proteina', 'kcal') }) : undefined))),
  despensa: (x) => lista(x, (y) => (esObj(y) && esTexto(y.ing) && esNum(y.cantidad) ? campos(y, { caduca: opcional(esTexto) }) : undefined)),
  recetasHechas: (x) => lista(x, (y) => (esObj(y) && esTexto(y.titulo) ? fijar(y, { id: conId(y, y.titulo), ids: textos(y.ids) ?? [], ...nums(y, 'variante', 'fecha') }) : undefined)),
  sobras: (x) => lista(x, (y) => (esObj(y) && esTexto(y.titulo) ? fijar(y, { id: conId(y, y.titulo), ...nums(y, 'raciones', 'proteina', 'kcal', 'fecha') }) : undefined)),
  misAlimentos: (x) => lista(x, alimento),
  preferencias: (x) => (esObj(x) ? fijar(x, { dieta: uno(['todo', 'vegetariana', 'vegana'], 'todo')(x.dieta), grupos: textos(x.grupos) ?? [], noGusta: textos(x.noGusta) ?? [] }) : undefined),
  menu: (x) => (menuValido(x) ? x : null),
  agua: (x) => mapa(x, (v) => (esNum(v) ? v : undefined)),
  medidas: (x) => mapa(x, mediciones),
  animo: (x) => mapa(x, (v) => (esObj(v) && esNum(v.sueno) && esNum(v.energia) ? v : undefined)),
  precios: (x) => mapa(x, (v) => (esObj(v) && esNum(v.euros) && esNum(v.cantidad) && esFecha(v.fecha) ? v : undefined)),
  voz: (x) => (typeof x === 'boolean' ? x : undefined),
  medallasVistas: textos,
  misiones: (x) => campos(x, { omitidas: (y) => mapa(y, textos) ?? {}, hechas: (y) => mapa(y, textos) ?? {} }),
  ajustes: (x) =>
    campos(x, {
      apariencia: (y) => (esObj(y) ? y : undefined),
      inicio: (y) => (esObj(y) ? fijar(y, { ocultas: textos(y.ocultas) ?? [] }) : undefined),
      // Si no se entiende quién podía ver el perfil, lo prudente es que nadie.
      arena: (y) => campos(y, { visible: uno(['amigos', 'nadie'], 'nadie'), compartir: (z) => (esObj(z) ? z : {}), apodo: texto, demo: (z) => (esObj(z) ? z : undefined) }),
      xp: (y) => campos(y, { semanas: (z) => mapa(z, (v) => (Array.isArray(v) && v.length >= 3 && v.every(esNum) ? v : undefined)) ?? {}, retos: (z) => mapa(z, (v) => (esNum(v) ? v : undefined)), picos: (z) => mapa(z, (v) => (esNum(v) ? v : undefined)) }),
      dificultad: (y) => campos(y, { cambio: opcional(esNum), silenciarHasta: opcional(esNum) }),
      sync: (y) => (esObj(y) ? y : undefined), // su contenido lo revisa fusion.ts
      consentimientos: (y) => campos(y, { sensaciones: (z) => (esObj(z) && typeof z.valor === 'boolean' && esNum(z.v) && esNum(z.ts) ? campos(z, { retirado: opcional(esNum) }) : undefined) }),
    }),
};

// Solo los campos que traiga `x`, ya revisados (para restaurar una copia o fusionar sin inventar lo que falta).
export const limpiar = (x: unknown): Partial<Datos> => (campos(x, CAMPOS) ?? {}) as Partial<Datos>;
// Un documento completo y utilizable, venga lo que venga: lo que falte o no sirva, con su valor inicial.
export const sanear = (x: unknown): Datos => ({ ...datosIniciales(), ...limpiar(x) });

// ¿Es una copia de FORJA de la que se pueda sacar algo?
export function esCopiaValida(x: unknown): boolean {
  if (!esObj(x) || !Array.isArray(x.rutinas) || !Array.isArray(x.sesiones)) return false;
  const l = limpiar(x);
  return x.rutinas.length + x.sesiones.length === 0 || (l.rutinas ?? []).length + (l.sesiones ?? []).length > 0;
}

// Archivo que elige la persona en «Restaurar copia». Se comprueba antes de tocar nada.
export const COPIA_MAX_BYTES = 6 * 1024 * 1024; // el navegador guarda unos 5 MB por web, y la cuenta admite 3
const poco = (x: unknown, nivel = 0): boolean => !x || typeof x !== 'object' || (nivel < 40 && Object.values(x).every((v) => poco(v, nivel + 1)));
export function leerCopia(texto: string, ahora = Date.now()): Datos | null {
  try {
    const x: unknown = JSON.parse(texto);
    if (!poco(x) || !esCopiaValida(x)) return null; // demasiado anidado: no lo ha hecho FORJA
    const copia = JSON.parse(texto, (k, v) => (k === '__proto__' ? undefined : v)) as Datos;
    // Las marcas de «cambiado» no pueden ser futuras: se recortan a ahora.
    const s = copia.ajustes?.sync;
    if (esObj(s)) for (const m of [s.mod, s.borrados]) if (esObj(m)) for (const k of Object.keys(m)) if (Number(m[k]) > ahora) m[k] = ahora;
    return copia;
  } catch {
    return null;
  }
}

// ---------- Leer y guardar ----------
// Lo que no se pudo leer (entero o en parte) se aparta aquí, por si se puede recuperar.
const CLAVE_DANADO = `${CLAVE}:danado`;
export const copiaDanada = (): Promise<string | null> => AsyncStorage.getItem(CLAVE_DANADO).catch(() => null);
export const olvidarCopiaDanada = (): Promise<void> => AsyncStorage.removeItem(CLAVE_DANADO).catch(() => {});

async function apartarDanado(original: string) {
  try {
    await AsyncStorage.setItem(CLAVE_DANADO, original);
  } catch {
    // Almacenamiento lleno: no caben los dos. Se le deja al original el sitio que ya ocupaba.
    try {
      await AsyncStorage.removeItem(CLAVE);
      await AsyncStorage.setItem(CLAVE_DANADO, original);
    } catch {
      await AsyncStorage.setItem(CLAVE, original).catch(() => {});
    }
  }
}

// Si el navegador no deja leer, la app arranca vacía, pero no se escribe encima de lo que pudiera haber.
let sinLectura = false;

export async function cargar(): Promise<Datos> {
  let texto: string | null = null;
  try {
    texto = await AsyncStorage.getItem(CLAVE);
    sinLectura = false;
  } catch {
    sinLectura = true;
    return datosIniciales();
  }
  try {
    if ((await AsyncStorage.getItem(MARCA_BETA)) === null) {
      if (texto) await AsyncStorage.setItem(COPIA_PREVIA, texto);
      await AsyncStorage.setItem(MARCA_BETA, JSON.stringify({ v: 1, fecha: Date.now(), conDatos: !!texto, visto: false }));
    }
  } catch {
    /* si no se puede guardar la copia, se sigue: los datos originales no se tocan */
  }
  if (!texto) return datosIniciales();
  let leido: unknown;
  try {
    leido = JSON.parse(texto);
  } catch {
    leido = null;
  }
  if (!esObj(leido)) {
    await apartarDanado(texto);
    return datosIniciales();
  }
  const limpio = limpiar(leido);
  // Se ha tenido que corregir o quitar algo: el original se guarda aparte (si no hay ya otro, que puede ser peor).
  if (limpio !== leido && (await copiaDanada()) === null) await AsyncStorage.setItem(CLAVE_DANADO, texto).catch(() => {});
  return { ...datosIniciales(), ...limpio };
}

// Dice si se ha podido escribir (almacenamiento lleno, navegador que no deja…). Nunca lanza.
export async function guardar(d: Datos): Promise<boolean> {
  if (sinLectura) return false;
  try {
    await AsyncStorage.setItem(CLAVE, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}

const normal = (s: string) => s.trim().toLowerCase();
export const mismoEjercicio = (a: string, b: string) => normal(a) === normal(b);

export function ultimaVez(sesiones: Sesion[], nombre: string): SerieGuardada[] {
  for (const s of sesiones) {
    const e = s.ejercicios.find((x) => mismoEjercicio(x.nombre, nombre));
    if (!s.descarga && e?.series.length) return e.series;
  }
  return [];
}

export const pesoMaximo = (series: SerieGuardada[]) =>
  series.reduce((m, s) => Math.max(m, s.peso), 0);

export function historial(sesiones: Sesion[], nombre: string) {
  const puntos: { fecha: number; kg: number; reps: number }[] = [];
  for (const s of sesiones) {
    const e = s.ejercicios.find((x) => mismoEjercicio(x.nombre, nombre));
    if (!s.descarga && e?.series.length) puntos.push({ fecha: s.fecha, kg: pesoMaximo(e.series), reps: Math.max(...e.series.map((x) => x.reps)) });
  }
  // Sin peso (ejercicios en casa) se comparan las repeticiones. Si alguna vez se usó peso, solo los kilos: 12 repeticiones y 5 kg
  // no se pueden comparar (dominadas sin lastre y con lastre).
  const conPeso = puntos.some((x) => x.kg > 0);
  return puntos.filter((x) => !conPeso || x.kg > 0).map((x) => ({ fecha: x.fecha, max: conPeso ? x.kg : x.reps })).reverse();
}

export function nombresEjercicios(sesiones: Sesion[]) {
  const vistos = new Map<string, string>();
  for (const s of sesiones)
    for (const e of s.ejercicios)
      if (!vistos.has(normal(e.nombre))) vistos.set(normal(e.nombre), e.nombre);
  return [...vistos.values()];
}

// El punto puede ser decimal («62.5») o de millar («1.500,5»). Un solo punto con tres cifras detrás («62.500») es dudoso y se lee
// como decimal; en cantidades (gramos, ml, kcal) no hay duda y se usa `aCantidad`.
const MILLARES = /^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/;
const leerNumero = (t: string, millares: boolean) => {
  const n = parseFloat((millares ? t.replace(/\./g, '') : t).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
export const aNumero = (s: string) => {
  const t = s.trim();
  return leerNumero(t, MILLARES.test(t) && (t.includes(',') || t.indexOf('.') !== t.lastIndexOf('.')));
};
export const aCantidad = (s: string) => leerNumero(s.trim(), MILLARES.test(s.trim()));

export const formatoNum = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

export function iniciarActivo(rutina: Rutina, _sesiones: Sesion[], semanaDescarga = false, ligero = false): Activo {
  const descarga = semanaDescarga || ligero;
  return {
    rutinaNombre: rutina.nombre,
    inicio: Date.now(),
    finDescanso: null,
    descarga,
    ligero: ligero && !semanaDescarga,
    ejercicios: rutina.ejercicios.map((e) => {
      const n = e.series; // manda la rutina: una serie extra de otro día o una dificultad anterior no se quedan para siempre
      return {
        nombre: e.nombre,
        objetivo: e.reps,
        repsMax: e.repsMax,
        descanso: e.descanso,
        series: Array.from({ length: descarga ? Math.min(n, Math.max(2, n - 1)) : n }, () => ({ peso: '', reps: '', hecha: false })),
      };
    }),
  };
}

// Nadie entrena 14 horas: es un entreno que se quedó abierto. No se sabe cuándo acabó, así que a partir de 4 h la duración se
// estima con lo que se hizo: 5 min de calentamiento y, por cada serie, unos 40 s más su descanso.
const MAX_MINUTOS = 240;
function minutosDe(a: Activo, ahora: number) {
  const medidos = Math.max(1, Math.round((ahora - a.inicio) / 60000));
  if (medidos <= MAX_MINUTOS) return medidos;
  const segundos = a.ejercicios.reduce((n, e) => n + e.series.filter((s) => s.hecha).length * (40 + (e.descanso ?? 90)), 5 * 60);
  return Math.min(MAX_MINUTOS, Math.round(segundos / 60));
}

// `referencia`: lo que se ve en gris en cada campo vacío (ver `referenciaSerie` en reglas.ts). Una serie hecha con el campo vacío
// se guarda con eso, no con un cero.
export function cerrarActivo(a: Activo, referencia?: (e: EjercicioActivo, serie: number) => { peso: string; reps: string }): Sesion {
  const ahora = Date.now();
  return {
    id: nuevoId(),
    rutinaNombre: a.rutinaNombre,
    fecha: Math.min(a.inicio, ahora), // el día en que se empezó, aunque se termine pasada la medianoche o al día siguiente
    minutos: minutosDe(a, ahora),
    descarga: a.descarga,
    ejercicios: a.ejercicios
      .map((e) => ({
        nombre: e.nombre,
        series: e.series.flatMap((s, j) => {
          if (!s.hecha) return [];
          const ref = s.peso.trim() && s.reps.trim() ? null : (referencia?.(e, j) ?? { peso: '0', reps: String(e.objetivo) });
          return [{ peso: aNumero(s.peso.trim() || ref!.peso), reps: aNumero(s.reps.trim() || ref!.reps) }];
        }),
      }))
      .filter((e) => e.series.length > 0),
  };
}
