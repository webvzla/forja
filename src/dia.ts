// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Las tres metas del día que se ven en la mancuerna de Coach: entreno, proteína y agua. Solo cuenta lo apuntado (sin pantalla: la dibuja Mancuerna.tsx).
import { metaDia } from './calculos';
import { Datos, claveDia } from './datos';
import { diaHoy } from './reglas';
import { queToca } from './semana';

// Agua orientativa: 35 ml por kilo, redondeada a 50 ml. Sin perfil, 2 litros.
export const metaAgua = (d: Datos) => (d.perfil ? Math.round((d.perfil.peso * 35) / 50) * 50 : 2000);

export type MetaDelDia = { hecho: number; meta: number | null; fraccion: number }; // `fraccion`, de 0 a 1; sin meta que comparar, `meta` es null
export type ResumenDia = { entreno: MetaDelDia & { descanso: boolean }; proteina: MetaDelDia; agua: MetaDelDia; forjado: boolean };

const parte = (hecho: number, meta: number | null): MetaDelDia => ({ hecho, meta, fraccion: meta ? Math.max(0, Math.min(1, hecho / meta)) : 0 });

export function resumenDia(d: Datos): ResumenDia {
  const hoy = claveDia();
  const sesiones = d.sesiones.filter((s) => claveDia(s.fecha) === hoy);
  const series = sesiones.reduce((n, s) => n + s.ejercicios.reduce((t, x) => t + x.series.length, 0), 0);
  const { deHoy, hecha } = queToca(d, diaHoy());
  // En un día ligero o de descarga se hacen menos series a propósito, y un entreno fuera del plan no tiene cuántas comparar: hecho es hecho.
  const libre = !!sesiones.length && (!deHoy || sesiones.some((s) => s.descarga));
  const previstas = deHoy && (sesiones.length || !hecha) ? deHoy.ejercicios.reduce((n, x) => n + x.series, 0) : null;
  const entreno = libre ? { hecho: series, meta: null, fraccion: 1 } : parte(series, previstas);
  const descanso = !sesiones.length && previstas === null; // hoy no toca, o ya se hizo otro día de esta semana

  const proteina = parte((d.comida[hoy] ?? []).reduce((n, x) => n + x.proteina, 0), metaDia(d)?.proteina ?? null);
  const agua = parte(d.agua[hoy] ?? 0, metaAgua(d));
  return { entreno: { ...entreno, descanso }, proteina, agua, forjado: (descanso || entreno.fraccion >= 1) && proteina.fraccion >= 1 && agua.fraccion >= 1 };
}
