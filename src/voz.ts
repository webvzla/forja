import { Platform } from 'react-native';
import { ARCHIVO_VOZ, PIEZAS } from './vozPiezas';

// El coach por voz habla de dos maneras:
// - «sistema»: la voz del móvil. No corta la música, pero el iPhone la calla si está en silencio y la página no puede saberlo ni evitarlo.
// - «grabada»: la voz de FORJA, unida a partir de piezas y tocada como una canción. Suena en silencio, pero para la música que haya puesta.
// Decide la persona, que es la única que sabe si ha oído algo. Se recuerda en este dispositivo.
export type Modo = 'sistema' | 'grabada';
type Frase = { texto: string; piezas: string[]; pitido?: boolean };
type AlSaber = (fallo: string | null) => void;

const CLAVE_MODO = 'mi-gym:voz-modo';
const web = () => Platform.OS === 'web' && typeof window !== 'undefined';
const delSistema = () => (web() ? (window as any).speechSynthesis : null);
export const hayVozDelMovil = () => !!delSistema();
export const hayVoz = () => !!delSistema() || (web() && !!(window as any).Audio);

let modo: Modo | null | undefined;
/** null: todavía no ha dicho si la oye. */
export function modoVoz(): Modo | null {
  if (modo === undefined) {
    let x: string | null = null;
    try { x = web() ? localStorage.getItem(CLAVE_MODO) : null; } catch { /* sin permiso para guardar: se pregunta cada vez */ }
    modo = x === 'sistema' || x === 'grabada' ? x : null;
  }
  return modo ?? (delSistema() ? null : 'grabada');
}
export function ponerModoVoz(m: Modo) {
  callar();
  modo = m;
  try { localStorage.setItem(CLAVE_MODO, m); } catch { /* vale para esta vez */ }
}

/** Lo que se lee en pantalla al activar la voz o cuando no suena. */
export function textoVoz(fallo: string | null, grabada: boolean): string {
  if (fallo === 'sin-descargar') return 'No he podido descargar la voz. Solo hace falta conexión la primera vez.';
  if (fallo) return `Tu móvil no ha podido hablar (${fallo}). El entreno sigue igual: verás el descanso y la siguiente serie en pantalla.`;
  return grabada
    ? 'Esta voz suena aunque el móvil esté en silencio. Si no la oyes, sube el volumen. Si tienes música puesta, se parará.'
    : 'Te digo cuánto descansar y qué toca después. ¿Me has oído? Con el iPhone en silencio, esta voz no suena.';
}

// ---------- Frases ----------
export const claveVoz = (nombre: string) => nombre.trim().toLowerCase();

/** Un número entero en piezas. Delante de «kilos» o «segundos» es «veintiún»; solo o antes de «coma», «veintiuno»; con «repeticiones», «veintiuna». */
export function piezasNumero(n: number, forma: 'n' | 'u' | 'f' = 'n'): string[] {
  if (!Number.isInteger(n) || n < 0 || n > 999) return [];
  if (n === 0) return ['cero'];
  if (n === 100) return ['cien'];
  const r = n % 100;
  return [...(n > 100 ? [`c${Math.floor(n / 100)}`] : []), ...(r ? [`${r % 10 === 1 && r !== 11 ? forma : 'n'}${r}`] : [])];
}
export function piezasKilos(kg: number): string[] {
  const cent = Math.round(kg * 100);
  const n = Math.floor(cent / 100);
  const d = cent % 100;
  if (!(cent > 0) || n > 999) return [];
  const resto = n % 100;
  if (!d && n <= 100) return [`k${n}`];
  if (!d) return resto > 1 ? [`c${Math.floor(n / 100)}`, `k${resto}`] : [...piezasNumero(n), 'kilos'];
  const suelto = { 25: 'd25', 50: 'd5', 75: 'd75' }[d];
  if (suelto) return [...piezasNumero(n, 'u'), suelto];
  return [...piezasNumero(n, 'u'), 'coma', ...(d < 10 ? ['cero'] : []), ...piezasNumero(d % 10 ? d : d / 10), 'kilos'];
}
const piezasRepeticiones = (n: number) => (!(n > 0) ? [] : n <= 30 ? [`r${n}`] : [...piezasNumero(n, 'f'), 'repeticiones']);
const piezasDescanso = (seg: number) =>
  seg === 60 ? ['minuto']
    : seg > 0 && seg % 60 === 0 ? (PIEZAS[`m${seg / 60}`] ? [`m${seg / 60}`] : [...piezasNumero(seg / 60), 'minutos'])
    : PIEZAS[`sg${seg}`] ? [`sg${seg}`] : [...piezasNumero(seg), 'segundos'];

export const FRASE_ACTIVADA: Frase = { texto: 'Coach por voz activado. Te aviso al acabar cada descanso.', piezas: ['activado'] };
export const FRASE_TODO: Frase = { texto: 'Has terminado todas las series, ¡buen trabajo!', piezas: ['todo'] };
export const fraseHecha = (seg: number): Frase => ({
  texto: `Serie hecha. Descansa ${seg >= 60 && seg % 60 === 0 ? `${seg / 60} ${seg === 60 ? 'minuto' : 'minutos'}` : `${seg} segundos`}.`,
  piezas: ['hecha', ...piezasDescanso(seg)],
});
export function fraseFin(q: { nombre: string; serie: number; kg: number; reps: string } | null): Frase {
  if (!q) return { texto: `Fin del descanso. ${FRASE_TODO.texto}`, piezas: ['fin', ...FRASE_TODO.piezas], pitido: true };
  const nombre = `e:${claveVoz(q.nombre)}`;
  return {
    texto: `Fin del descanso. ${q.nombre}, serie ${q.serie}${q.kg > 0 ? `, ${String(q.kg).replace('.', ' coma ')} kilos` : ''}, ${q.reps} repeticiones.`,
    piezas: [
      'fin',
      PIEZAS[nombre] ? nombre : 'siguiente', // de los ejercicios que escribe la persona no hay grabación
      ...(q.serie <= 12 ? [`s${q.serie}`] : ['serie', ...piezasNumero(q.serie, 'u')]),
      ...(q.kg > 0 ? piezasKilos(q.kg) : []),
      ...piezasRepeticiones(parseInt(q.reps, 10)),
    ],
    pitido: true,
  };
}

// ---------- Hablar ----------
let turno = 0; // la última frase pedida: las anteriores ya no avisan de nada
export function decir(f: Frase, alSaber?: AlSaber) {
  if (!web()) return;
  turno++;
  if (modoVoz() === 'grabada') void decirGrabada(f, turno, alSaber);
  else hablar(f.texto, alSaber);
}
export function callar() {
  turno++;
  clearTimeout(porDecir);
  delSistema()?.cancel();
  audio?.pause();
}

// `alSaber` dice si el móvil ha empezado a hablar (null) o por qué no: Safari a veces se calla sin dar ningún error.
const frases = new Set<unknown>(); // si nadie las guarda, algún navegador las tira antes de decirlas
let porDecir: ReturnType<typeof setTimeout> | undefined;
function hablar(texto: string, alSaber?: AlSaber) {
  const s = delSistema();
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

// ---------- Voz grabada ----------
const HZ = 16000;
type Sonido = { muestras: Int16Array; hz: number }; // en 16 bits ocupa la mitad de memoria
let audio: HTMLAudioElement | null = null; // siempre el mismo: el iPhone deja que siga sonando solo el que empezó con un toque
let voz: Sonido | null = null;
let bajando: Promise<void> | null = null;

/** Baja la voz una vez y la deja guardada para usarla sin conexión (el service worker sirve cualquier copia guardada). */
export function prepararVoz(): Promise<void> {
  if (!web() || voz) return Promise.resolve();
  bajando ??= (async () => {
    const caja = typeof caches === 'undefined' ? null : await caches.open('voz-forja').catch(() => null); // no empieza por «forja-»: esas se borran en cada versión
    let r = await caja?.match(ARCHIVO_VOZ);
    if (!r) {
      r = await fetch(ARCHIVO_VOZ);
      if (!r.ok) throw new Error(`voz ${r.status}`);
      const copia = r.clone();
      void caja?.keys().then((k) => Promise.all(k.map((x) => caja.delete(x)))).then(() => caja.put(ARCHIVO_VOZ, copia)).catch(() => {});
    }
    const bytes = await r.arrayBuffer();
    const b: AudioBuffer = await new OfflineAudioContext(1, 1, HZ).decodeAudioData(bytes);
    voz = { muestras: Int16Array.from(b.getChannelData(0), (v) => Math.max(-1, Math.min(1, v)) * 32767), hz: b.sampleRate };
  })().finally(() => { bajando = null; });
  return bajando;
}

/** Los tres pitidos del final del descanso. */
export function pitidos(hz: number): Int16Array {
  const x = new Int16Array(Math.round(hz * 0.8));
  for (const t of [0, 0.28, 0.56]) for (let i = 0, n = Math.round(hz * 0.18); i < n; i++) {
    x[Math.round(t * hz) + i] = 16000 * Math.sin((2 * Math.PI * 880 * i) / hz) * Math.min(1, i / 80, (n - i) / 80);
  }
  return x;
}
/** Une las piezas en una sola grabación: así no hay cortes entre ellas ni varios permisos que pedir. */
export function unirPiezas(s: Sonido, piezas: string[], pitido?: boolean): Int16Array {
  const margen = 0.06;
  const trozos = piezas.filter((p) => PIEZAS[p]).map((p) => s.muestras.subarray(Math.round((PIEZAS[p][0] - margen) * s.hz), Math.round((PIEZAS[p][1] + margen) * s.hz)));
  if (pitido) trozos.unshift(pitidos(s.hz));
  const todo = new Int16Array(trozos.reduce((n, t) => n + t.length, 0));
  let i = 0;
  for (const t of trozos) { todo.set(t, i); i += t.length; }
  return todo;
}
export function aWav(x: Int16Array, hz: number): ArrayBuffer {
  const b = new ArrayBuffer(44 + x.length * 2);
  const v = new DataView(b);
  const letras = (i: number, t: string) => [...t].forEach((l, j) => v.setUint8(i + j, l.charCodeAt(0)));
  letras(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); letras(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, hz, true); v.setUint32(28, hz * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  letras(36, 'data'); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, x[i], true);
  return b;
}
function sonar(x: Int16Array, hz: number): Promise<void> {
  audio ??= new Audio();
  if (audio.src.startsWith('blob:')) URL.revokeObjectURL(audio.src);
  audio.src = URL.createObjectURL(new Blob([aWav(x, hz)], { type: 'audio/wav' }));
  const s = (navigator as any).mediaSession;
  if (s && typeof MediaMetadata !== 'undefined') s.metadata = new MediaMetadata({ title: 'Coach por voz', artist: 'FORJA' }); // lo que enseña la pantalla de bloqueo
  return audio.play();
}
async function decirGrabada(f: Frase, mio: number, alSaber?: AlSaber) {
  const suena = (pitido?: boolean) => sonar(unirPiezas(voz!, f.piezas, pitido), voz!.hz);
  try {
    if (voz) await suena(f.pitido);
    else {
      // Aún no está bajada. El pitido suena ya, dentro del toque, porque el iPhone solo deja seguir a lo que empezó así; la frase va después.
      const acabe = new Promise((r) => setTimeout(r, 850));
      sonar(pitidos(HZ), HZ).catch(() => {});
      await prepararVoz();
      await acabe;
      if (mio !== turno) return;
      await suena();
    }
    if (mio === turno) alSaber?.(null);
  } catch (e) {
    if (mio === turno) alSaber?.(voz ? (e as Error)?.name || 'error' : 'sin-descargar');
  }
}
