// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Qué toca hoy y qué queda de la semana, según tu plan y tus entrenos (sin pantalla: lo dibuja Hoy.tsx).
import { Datos, Rutina } from './datos';
import { diaHoy, inicioSemana } from './reglas';

export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

// Un entreno cuenta para una rutina si lleva su nombre (también en su versión «sin gym» o ligera: «Torso A (en casa)»).
export const esDeRutina = (nombreSesion: string, rutina: string) => nombreSesion === rutina || nombreSesion.startsWith(`${rutina} (`);
export const hechaEstaSemana = (d: Datos, r: Rutina) => d.sesiones.some((s) => s.fecha >= inicioSemana() && esDeRutina(s.rutinaNombre, r.nombre));

// Lo que toca: la rutina de hoy; si hoy es descanso o ya está hecha, la siguiente pendiente de la semana (o la primera de la próxima).
export function queToca(d: Datos, hoy = diaHoy()) {
  const plan = d.rutinas.filter((x) => x.deCoach).sort((a, b) => (a.dia ?? 0) - (b.dia ?? 0));
  const deHoy = plan.find((x) => x.dia === hoy) ?? null;
  const hecha = !!deHoy && hechaEstaSemana(d, deHoy);
  const pendientes = plan.filter((x) => x !== deHoy && !hechaEstaSemana(d, x));
  const siguiente = pendientes.find((x) => (x.dia ?? 0) > hoy) ?? plan[0] ?? null;
  return { plan, deHoy, hecha, siguiente, atrasada: pendientes.find((x) => (x.dia ?? 0) < hoy) ?? null };
}

// Duración real: la media de tus últimas tres veces con esa rutina. Sin entrenos guardados no se inventa ninguna.
export function minutosHabituales(d: Datos, r: Rutina): number | null {
  const m = d.sesiones.filter((s) => esDeRutina(s.rutinaNombre, r.nombre) && s.minutos >= 5).slice(0, 3).map((s) => s.minutos);
  return m.length ? Math.round(m.reduce((a, b) => a + b, 0) / m.length) : null;
}
