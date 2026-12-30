// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// El apodo de Arena: saber si la persona lo ha elegido y guardarlo en el servidor. La pantalla está en ElegirApodo.tsx.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { apodoValido } from './competicion';
import { sb, usuarioGuardado } from './nube';
import { miPerfil, textoError } from './servidorArena';

export const AYUDA_APODO = 'Ese apodo no vale. Usa entre 2 y 24 letras o números, y que no se parezca a FORJA ni a su equipo.';
const noVale = (x: unknown) => (x as { code?: string })?.code === '22023'; // el servidor lo rechaza: también mira parecidos que la app no ve
export const errorApodo = (x: unknown) => (noVale(x) ? AYUDA_APODO : textoError(x));

// Al crear la cuenta, el servidor pone «Atleta-» y el principio de su identificador. Mientras siga así, nadie lo ha elegido.
export const apodoAutomatico = (p: { id: string; apodo: string }) => p.apodo === `Atleta-${p.id.replace(/-/g, '').slice(0, 4).toUpperCase()}`;
// El que se eligió en el móvil, o vacío si sigue el de partida («Tú») o no vale.
const elegidoEnElMovil = (a: string) => { const x = a.trim(); return x.toLowerCase() !== 'tú' && apodoValido(x) ? x : ''; };

const clave = (uid: string) => `forja:arena-apodo:${uid}`; // en este dispositivo ya se ha preguntado, o ya tiene uno
export const olvidarApodo = (uid: string) => AsyncStorage.removeItem(clave(uid)).catch(() => {});
export async function apodoPreguntado() {
  const uid = (await usuarioGuardado())?.id;
  if (uid) await AsyncStorage.setItem(clave(uid), '1').catch(() => {});
}

// Directo, sin cola: quien lo escribe tiene que saber en el momento si vale.
export async function guardarApodo(apodo: string) {
  if (!sb) throw new Error('sin conexión');
  const { error } = await sb.rpc('actualizar_perfil', { p_apodo: apodo });
  if (error) throw error;
  await apodoPreguntado();
}

export type PedirApodo = { actual: string; sugerido: string; error: string };
// ¿Hay que pedirle un apodo? null = no. Falla si no hay conexión.
export async function mirarApodo(enElMovil: string): Promise<PedirApodo | null> {
  const uid = (await usuarioGuardado())?.id; // sin red: a quien ya contestó no se le hace esperar
  if (!uid || (await AsyncStorage.getItem(clave(uid)))) return null;
  const perfil = await miPerfil();
  if (!apodoAutomatico(perfil)) {
    await apodoPreguntado();
    return null;
  }
  const sugerido = elegidoEnElMovil(enElMovil); // lo eligió, pero no llegó
  if (!sugerido) return { actual: perfil.apodo, sugerido, error: '' };
  try {
    await guardarApodo(sugerido);
    return null;
  } catch (x) {
    if (!noVale(x)) throw x;
    return { actual: perfil.apodo, sugerido, error: AYUDA_APODO };
  }
}
