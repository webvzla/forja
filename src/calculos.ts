// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Lógica de: comida según entreno, proteína más barata, mapa muscular, medallas, discos y voz.
import { Platform } from 'react-native';

import { macrosDe, porId } from './alimentos';
import { Datos, Perfil, claveDia, pesoMaximo, zonas } from './datos';
import { Patron, inicioSemana, minimoKcal, nutricion, patronDe, sumarDias } from './reglas';

const DIA = 86400000;

// ---------- Comida según el entreno del día ----------
export type MetaDia = { kcal: number; proteina: number; tipo: 'pierna' | 'entreno' | 'descanso'; delta: number; rutina: string | null };

const EXTRA = { pierna: 250, entreno: 150 } as const;
const tipoDe = (rutina: string) => (/pierna|cuerpo completo/i.test(rutina) ? 'pierna' : 'entreno');

// Lo que se suma los días de entreno se quita en los de descanso, para que la media de la semana no cambie. En descanso se quitan
// como mucho 400 kcal y nunca se baja del mínimo: si no da para compensar, se suma menos los días de entreno (o nada).
function reparto(d: Datos, perfil: Perfil, kcal: number) {
  const plan = new Map<number, string>();
  for (const r of d.rutinas) if (r.deCoach && r.dia !== undefined && !plan.has(r.dia)) plan.set(r.dia, r.nombre);
  const extras: number[] = plan.size ? [...plan.values()].map((n) => EXTRA[tipoDe(n)]) : Array.from({ length: perfil.dias }, () => 175);
  const descansos = Math.max(0, 7 - extras.length);
  const tope = descansos * Math.min(400, Math.max(0, kcal - minimoKcal(perfil)));
  const suma = extras.reduce((a, b) => a + b, 0);
  const ajustar = (x: number) => (suma > tope ? Math.floor((x * tope) / suma / 50) * 50 : x);
  return { ajustar, quita: descansos ? Math.round(extras.reduce((a, x) => a + ajustar(x), 0) / descansos / 50) * 50 : 0 };
}

export function metaDia(d: Datos, t = Date.now()): MetaDia | null {
  if (!d.perfil) return null;
  const n = nutricion(d.perfil);
  const dia = (new Date(t).getDay() + 6) % 7;
  const hecho = d.sesiones.find((s) => claveDia(s.fecha) === claveDia(t));
  const plan = d.rutinas.find((r) => r.deCoach && r.dia === dia);
  const rutina = hecho?.rutinaNombre ?? plan?.nombre ?? null;
  const { ajustar, quita } = reparto(d, d.perfil, n.kcal);
  const tipo = rutina ? tipoDe(rutina) : 'descanso';
  const delta = tipo === 'descanso' ? 0 - quita : ajustar(EXTRA[tipo]);
  return { kcal: n.kcal + delta, proteina: n.proteina, tipo, delta, rutina };
}

export function textoMetaDia(m: MetaDia) {
  if (!m.delta) return m.tipo === 'descanso' ? 'Hoy descansas: come como cualquier otro día.' : `Hoy toca ${m.rutina}: come como cualquier otro día, con los carbohidratos cerca del entreno.`;
  if (m.tipo === 'descanso') return `Hoy descansas: ${-m.delta} kcal menos, sobre todo en carbohidratos. La proteína se mantiene.`;
  return `Hoy toca ${m.rutina}: ${m.delta} kcal más en carbohidratos (arroz, pasta, patata, avena) para rendir y recuperar.`;
}

// ---------- Proteína más barata ----------
export type Precio = { euros: number; cantidad: number; fecha: number };

export function rankingProteina(d: Datos) {
  return Object.entries(d.precios ?? {})
    .flatMap(([id, pr]) => {
      const ing = porId(id);
      if (!ing || !pr.euros || !pr.cantidad) return [];
      const prot = macrosDe(ing, pr.cantidad).p;
      if (prot < 5 || ing.p / (ing.unidad === 'ud' ? 1 : ing.por / 100) < 3) return [];
      return [{ id, nombre: ing.nombre, eur100: (pr.euros / prot) * 100, fecha: pr.fecha }];
    })
    .sort((a, b) => a.eur100 - b.eur100);
}

// ---------- Mapa muscular ----------
export type Musculo = 'pecho' | 'hombros' | 'biceps' | 'triceps' | 'espalda' | 'abdomen' | 'cuadriceps' | 'femoral' | 'gluteo' | 'gemelos';
export const NOMBRE_MUSCULO: Record<Musculo, string> = {
  pecho: 'Pecho', hombros: 'Hombros', biceps: 'Bíceps', triceps: 'Tríceps', espalda: 'Espalda',
  abdomen: 'Abdomen', cuadriceps: 'Cuádriceps', femoral: 'Femoral', gluteo: 'Glúteo', gemelos: 'Gemelos',
};
// Músculo principal (cuenta 1 serie) y secundarios (media serie).
const TRABAJA: Record<Patron, [Musculo[], Musculo[]]> = {
  empuje_h: [['pecho'], ['triceps', 'hombros']],
  empuje_v: [['hombros'], ['triceps']],
  empuje_aux: [['pecho', 'hombros'], []],
  triceps: [['triceps'], []],
  tiron_v: [['espalda'], ['biceps']],
  tiron_h: [['espalda'], ['biceps', 'hombros']],
  biceps: [['biceps'], []],
  rodilla: [['cuadriceps'], ['gluteo']],
  cadera: [['femoral', 'gluteo'], ['espalda']],
  unilateral: [['cuadriceps', 'gluteo'], []],
  gemelos: [['gemelos'], []],
  core: [['abdomen'], []],
};

export function musculosSemana(d: Datos): Record<Musculo, number> {
  const r = Object.fromEntries(Object.keys(NOMBRE_MUSCULO).map((m) => [m, 0])) as Record<Musculo, number>;
  const lunes = inicioSemana();
  for (const s of d.sesiones) {
    if (s.fecha < lunes) continue;
    for (const e of s.ejercicios) {
      const p = patronDe(e.nombre);
      if (!p) continue;
      const [prin, sec] = TRABAJA[p];
      prin.forEach((m) => (r[m] += e.series.length));
      sec.forEach((m) => (r[m] += e.series.length / 2));
    }
  }
  return r;
}

// ---------- Medallas ----------
export type Medalla = { id: string; icono: string; titulo: string; texto: string; hecho: boolean; progreso?: string };

function semanasCumplidas(d: Datos) {
  const obj = d.perfil?.dias ?? 3;
  let racha = 0, mejor = 0;
  const lunes = inicioSemana();
  for (let i = 104; i >= 0; i--) {
    const desde = sumarDias(lunes, -7 * i);
    const hasta = sumarDias(desde, 7);
    const n = d.sesiones.filter((s) => s.fecha >= desde && s.fecha < hasta).length;
    if (n >= obj) mejor = Math.max(mejor, ++racha);
    else if (i > 0) racha = 0;
  }
  return mejor;
}

function contarRecords(d: Datos) {
  const mejor = new Map<string, number>();
  let n = 0;
  for (const s of [...d.sesiones].reverse()) {
    if (s.descarga) continue;
    for (const e of s.ejercicios) {
      const k = e.nombre.trim().toLowerCase();
      const m = pesoMaximo(e.series);
      if (m <= 0) continue;
      if (mejor.has(k) && m > mejor.get(k)!) n++;
      mejor.set(k, Math.max(m, mejor.get(k) ?? 0));
    }
  }
  return n;
}

function diasProteinaSeguidos(d: Datos) {
  if (!d.perfil) return 0;
  const meta = nutricion(d.perfil).proteina;
  let mejor = 0, racha = 0;
  const dias = Object.keys(d.comida).sort();
  let anterior = 0;
  for (const k of dias) {
    const t = new Date(`${k}T12:00:00`).getTime();
    const ok = (d.comida[k] ?? []).reduce((n, x) => n + x.proteina, 0) >= meta;
    racha = ok ? (anterior && t - anterior < 1.5 * DIA ? racha + 1 : 1) : 0;
    if (ok) anterior = t;
    mejor = Math.max(mejor, racha);
  }
  return mejor;
}

export function medallas(d: Datos): Medalla[] {
  const n = d.sesiones.length;
  const sem = semanasCumplidas(d);
  const rec = contarRecords(d);
  const prot = diasProteinaSeguidos(d);
  const recetas = d.recetasHechas.length;
  const m = (id: string, icono: string, titulo: string, texto: string, valor: number, meta: number): Medalla => ({
    id, icono, titulo, texto, hecho: valor >= meta, progreso: valor >= meta ? undefined : `${Math.floor(valor)}/${meta}`,
  });
  return [
    m('e1', '🏁', 'Primer paso', 'Tu primer entreno', n, 1),
    m('e10', '💪', 'Constante', '10 entrenos', n, 10),
    m('e25', '🏅', 'Comprometido', '25 entrenos', n, 25),
    m('e50', '🏋️', 'Imparable', '50 entrenos', n, 50),
    m('e100', '🦾', 'Leyenda', '100 entrenos', n, 100),
    m('s1', '📅', 'Semana completa', 'Cumple tus días de una semana', sem, 1),
    m('s4', '🔥', 'Un mes en racha', '4 semanas seguidas cumpliendo', sem, 4),
    m('s12', '☄️', 'Tres meses en racha', '12 semanas seguidas', sem, 12),
    m('r1', '⭐', 'Primer récord', 'Supera tu peso en un ejercicio', rec, 1),
    m('r25', '🏆', 'Cazarrécords', '25 récords', rec, 25),
    m('p7', '🥩', 'Proteína perfecta', '7 días seguidos cumpliendo la proteína', prot, 7),
    m('c1', '🍳', 'Chef', 'Cocina tu primera receta', recetas, 1),
    m('c10', '👨‍🍳', 'Cocinillas', '10 recetas distintas', recetas, 10),
    m('z', '🎯', 'Con foco', 'Elige zonas a priorizar', zonas(d.perfil).length, 1),
  ];
}

// ---------- Calculadora de discos ----------
export const DISCOS = [25, 20, 15, 10, 5, 2.5, 1.25];
export function discosPorLado(peso: number, barra: number) {
  let resto = Math.round(((peso - barra) / 2) * 100) / 100;
  if (resto < 0) return null;
  const lista: number[] = [];
  for (const dsc of DISCOS) while (resto >= dsc - 0.001) { lista.push(dsc); resto = Math.round((resto - dsc) * 100) / 100; }
  return { lista, sobra: resto };
}
const CON_BARRA = ['press de banca', 'press militar', 'remo con barra', 'curl con barra', 'sentadilla', 'peso muerto', 'peso muerto rumano', 'hip thrust', 'press inclinado con barra'];
export const esConBarra = (nombre: string) => {
  const n = nombre.trim().toLowerCase();
  return CON_BARRA.includes(n) || n.includes('con barra');
};

// ---------- Voz ----------
// `alSaber` dice si el móvil ha empezado a hablar (null) o por qué no: Safari a veces se calla sin dar ningún error.
const frases = new Set<unknown>(); // si nadie las guarda, algún navegador las tira antes de decirlas
let porDecir: ReturnType<typeof setTimeout> | undefined;
export function callar() {
  clearTimeout(porDecir);
  if (hayVoz()) (window as any).speechSynthesis.cancel();
}
export function hablar(texto: string, alSaber?: (fallo: string | null) => void) {
  if (Platform.OS !== 'web') return;
  const s = (window as any).speechSynthesis;
  if (!s) return;
  // La primera frase puede dejar la página parada hasta que el sistema prepara la voz: antes se pinta el cambio y se guarda la serie.
  let espera: ReturnType<typeof setTimeout> | undefined;
  let sabido = false;
  const saber = (fallo: string | null | undefined) => {
    if (sabido) return;
    sabido = true;
    clearTimeout(espera);
    if (fallo !== undefined) alSaber?.(fallo);
  };
  clearTimeout(porDecir);
  porDecir = setTimeout(() => {
    try {
      if (s.speaking || s.pending) s.cancel();
      const u = new (window as any).SpeechSynthesisUtterance(texto);
      u.lang = 'es-ES';
      u.rate = 1.05;
      u.onstart = () => saber(null);
      u.onend = () => { frases.delete(u); saber(null); };
      // Si otra frase la corta no es un fallo: ya avisará la nueva.
      u.onerror = (ev: { error?: string }) => { frases.delete(u); saber(ev.error === 'interrupted' || ev.error === 'canceled' ? undefined : ev.error || 'error'); };
      frases.add(u);
      s.speak(u);
      espera = setTimeout(() => saber(document.visibilityState === 'visible' ? 'sin-respuesta' : undefined), 5000); // en segundo plano no se sabe
    } catch {
      saber('error');
    }
  }, 60);
}
export const hayVoz = () => Platform.OS === 'web' && typeof window !== 'undefined' && !!(window as any).speechSynthesis;
