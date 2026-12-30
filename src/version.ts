// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Versión de la app, registro de novedades y comprobación de «hay una versión nueva».
// La versión debe coincidir con `expo.version` de app.json (lo comprueba scripts/lanzamiento.mjs y una prueba).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export const VERSION = '1.0.0-beta.6';
export const NOMBRE_APP = 'FORJA BETA';

export type CambioNovedad = { tipo: 'nuevo' | 'mejora' | 'arreglo'; texto: string };
export type Novedad = { version: string; fecha: string; titulo: string; cambios: CambioNovedad[] };

// La más reciente primero. Cada versión publicada añade aquí su entrada (es lo que ven las personas en «Qué hay de nuevo»).
export const NOVEDADES: Novedad[] = [
  {
    version: '1.0.0-beta.6',
    fecha: '2026-12-30',
    titulo: 'Elige tu apodo',
    cambios: [
      { tipo: 'nuevo', texto: 'Al entrar en Arena, FORJA te pregunta qué apodo quieres. Así tus amigos te reconocen en el ranking y en los retos.' },
      { tipo: 'mejora', texto: 'Puedes cambiar tu apodo desde el Top de Arena o desde Amigos, y te dice al momento si vale.' },
      { tipo: 'arreglo', texto: 'Con mala cobertura, el ranking de Arena ya no se queda un minuto cargando.' },
    ],
  },
  {
    version: '1.0.0-beta.5',
    fecha: '2026-12-30',
    titulo: 'El coach se oye también en silencio',
    cambios: [
      { tipo: 'nuevo', texto: 'Si tienes el móvil en silencio y no oyes al coach, toca «Voz» en el entreno y después «No la oigo». FORJA usará su propia voz, que suena igual. Si tienes música puesta, la parará.' },
      { tipo: 'mejora', texto: 'Al activar la voz, FORJA te pregunta si la has oído.' },
    ],
  },
  {
    version: '1.0.0-beta.4',
    fecha: '2026-12-29',
    titulo: 'Forja tu día',
    cambios: [
      { tipo: 'nuevo', texto: 'La mancuerna del día: en Coach ves de un vistazo tu entreno, tu proteína y tu agua. Cada disco se enciende con lo que apuntas y, si cumples los tres, has forjado el día.' },
      { tipo: 'nuevo', texto: 'Aspecto nuevo en toda la app: fondo negro, cifras grandes y tarjetas más limpias. Tus temas y tu tamaño de letra siguen igual.' },
      { tipo: 'mejora', texto: 'En el entreno, los kilos, las repeticiones y la cuenta del descanso se leen desde más lejos.' },
      { tipo: 'mejora', texto: 'En Rutinas, el botón de color es el del entreno que toca hoy.' },
      { tipo: 'arreglo', texto: 'Ya no sale un borde azul alrededor de los botones al abrirse un aviso en el iPhone.' },
    ],
  },
  {
    version: '1.0.0-beta.3',
    fecha: '2026-12-29',
    titulo: 'FORJA se actualiza sola',
    cambios: [
      { tipo: 'nuevo', texto: 'Cuando hay una versión nueva, FORJA se actualiza sola al volver a la app. Si estás entrenando o escribiendo algo, espera para no cortarte.' },
    ],
  },
  {
    version: '1.0.0-beta.2',
    fecha: '2026-12-29',
    titulo: 'Más rápida, más clara y sin depender de la cobertura',
    cambios: [
      { tipo: 'nuevo', texto: '«Hoy» en la portada: qué te toca, el botón de empezar y cómo llevas la semana, de un vistazo.' },
      { tipo: 'nuevo', texto: 'El botón «atrás» del móvil cierra lo que tengas abierto en vez de salir de la app.' },
      { tipo: 'nuevo', texto: 'Si quitas sin querer una comida, algo de la despensa o un ejercicio de tu rutina, puedes deshacerlo durante unos segundos.' },
      { tipo: 'nuevo', texto: 'En el ordenador y en tabletas, el menú va a la izquierda y se aprovecha mejor la pantalla.' },
      { tipo: 'mejora', texto: 'Con la sesión iniciada, FORJA se abre al instante aunque no haya cobertura, y sube tus cambios sola cuando vuelve.' },
      { tipo: 'mejora', texto: 'Iconos nuevos, botones más grandes, mejor contraste y más facilidades para usarla con lector de pantalla.' },
      { tipo: 'mejora', texto: 'El coach por voz explica para qué sirve, y si tu móvil no puede hablar te lo dice.' },
      { tipo: 'mejora', texto: '«Cómo se hace» enseña solo el ejercicio: el dibujo, los pasos y los errores frecuentes.' },
      { tipo: 'arreglo', texto: 'Cerrar sesión sin conexión ya la cierra de verdad, y te avisa antes si hay algo sin guardar en tu cuenta.' },
      { tipo: 'arreglo', texto: 'Si el navegador se queda sin sitio o un dato se daña, te lo decimos y puedes guardar una copia. Antes se perdía sin avisar.' },
      { tipo: 'arreglo', texto: 'Las calorías de los días de descanso compensan exactamente las de los días de entreno, sin bajar nunca del mínimo.' },
      { tipo: 'arreglo', texto: 'Los entrenos que acaban pasada la medianoche o que se quedan abiertos se guardan con su día y una duración razonable.' },
    ],
  },
  {
    version: '1.0.0-beta.1',
    fecha: '2026-11-18',
    titulo: 'FORJA BETA llega',
    cambios: [
      { tipo: 'nuevo', texto: 'Nivel FORJA (de Chispa a Acero), atributos y misiones diarias opcionales, sin penalizaciones.' },
      { tipo: 'nuevo', texto: 'Dificultad independiente de tu nivel físico y sugerencias para subir, mantener o bajar. Tú decides siempre.' },
      { tipo: 'nuevo', texto: 'ARENA: rankings y retos con tus amigos. No hay ranking público: en el ranking solo te ven los amigos que aceptas; en un reto, los demás participantes ven tu progreso.' },
      { tipo: 'nuevo', texto: 'Cuentas con sincronización entre dispositivos: lo que registras en el móvil y en el ordenador se une sin pisarse.' },
      { tipo: 'nuevo', texto: 'Ayuda y opiniones dentro de la app: cuéntanos errores, sugerencias o problemas con tus entrenos, con una captura de pantalla opcional (se limpia en tu dispositivo y es privada).' },
      { tipo: 'mejora', texto: 'Privacidad: «cómo ha ido» y «me dolió algo» solo se guardan en tu cuenta si lo activas (es opcional) y puedes retirarlo cuando quieras: se borran las respuestas, también en tus otros dispositivos cuando vuelven a sincronizar.' },
      { tipo: 'mejora', texto: 'Copia automática de tus datos antes de empezar con la beta, para no perder nunca lo que ya tenías.' },
      { tipo: 'mejora', texto: 'Las actualizaciones llegan más rápido y sin dejar versiones antiguas guardadas.' },
    ],
  },
];

const CLAVE_VISTA = 'mi-gym:novedades-vista';

export async function hayNovedadesSinVer(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(CLAVE_VISTA)) !== NOVEDADES[0].version;
  } catch {
    return false;
  }
}
export const marcarNovedadesVistas = () => AsyncStorage.setItem(CLAVE_VISTA, NOVEDADES[0].version).catch(() => {});

// Compara la versión que está publicada (version.json, que se genera al compilar) con la que está ejecutándose.
// Solo en la web ya publicada. Sin conexión o ante cualquier fallo, no avisa de nada.
export type EstadoVersion = { hayNueva: boolean; obligatoria: boolean; publicada: string | null };
export async function comprobarVersion(url = 'version.json'): Promise<EstadoVersion> {
  const nada: EstadoVersion = { hayNueva: false, obligatoria: false, publicada: null };
  if (Platform.OS !== 'web' || typeof fetch === 'undefined') return nada;
  try {
    const r = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return nada;
    const j = (await r.json()) as { version?: unknown; minima?: unknown };
    if (typeof j.version !== 'string' || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(j.version)) return nada;
    const obligatoria = typeof j.minima === 'string' && /^\d+\.\d+\.\d+(-[\w.]+)?$/.test(j.minima) && compararVersiones(VERSION, j.minima) < 0;
    return { hayNueva: j.version !== VERSION && compararVersiones(VERSION, j.version) < 0, obligatoria, publicada: j.version };
  } catch {
    return nada;
  }
}

// Se actualiza sola UNA vez por versión: si tras recargar sigue la de antes (la red ha servido una copia vieja), queda el aviso con su
// botón en vez de recargar sin parar. `pestana`: dónde estaba la persona, para devolverla ahí.
const CLAVE_SOLA = 'forja:se-actualiza';
export function actualizarSola(publicada: string, pestana: string): boolean {
  try {
    if (JSON.parse(sessionStorage.getItem(CLAVE_SOLA) ?? 'null')?.version === publicada) return false;
    sessionStorage.setItem(CLAVE_SOLA, JSON.stringify({ version: publicada, pestana }));
  } catch {
    return false; // sin dónde apuntarlo no se puede evitar la repetición: que decida la persona
  }
  window.location.reload();
  return true;
}
// Al abrir justo después: dónde estaba y si ya es la nueva. Solo lo dice una vez.
export function vueltaDeActualizar(): { pestana: string; actualizada: boolean } | null {
  try {
    const x = JSON.parse(sessionStorage.getItem(CLAVE_SOLA) ?? 'null') as { version?: string; pestana?: string } | null;
    if (!x?.version || !x.pestana) return null;
    sessionStorage.setItem(CLAVE_SOLA, JSON.stringify({ version: x.version }));
    return { pestana: x.pestana, actualizada: x.version === VERSION };
  } catch {
    return null;
  }
}

// «1.0.0-beta.2» > «1.0.0-beta.1» > «1.0.0-alpha»; sin sufijo es posterior a cualquier sufijo de la misma versión.
export function compararVersiones(a: string, b: string): number {
  const [na, pa = ''] = a.split('-');
  const [nb, pb = ''] = b.split('-');
  const x = na.split('.').map(Number);
  const y = nb.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0) ? -1 : 1;
  if (pa === pb) return 0;
  if (!pa) return 1;
  if (!pb) return -1;
  const sa = pa.split('.');
  const sb = pb.split('.');
  for (let i = 0; i < Math.max(sa.length, sb.length); i++) {
    const p = sa[i] ?? '';
    const q = sb[i] ?? '';
    if (p === q) continue;
    const np = Number(p);
    const nq = Number(q);
    if (p !== '' && q !== '' && !Number.isNaN(np) && !Number.isNaN(nq)) return np < nq ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}
