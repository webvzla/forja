// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Tras `expo export`: genera el service worker con la lista real de archivos, `version.json` (para el aviso de «hay una
// versión nueva») y añade .nojekyll (GitHub Pages ignoraría la carpeta _expo sin él).
//
// Importante (probado con scripts/pruebas/sustitucion-web.mjs): GitHub Pages sirve sus archivos con `max-age=600`, así que
// el navegador puede tener en su caché HTTP una portada ANTIGUA hasta 10 minutos. Por eso el service worker descarga sus
// archivos con `cache: 'reload'` (si no, guardaría la portada vieja para el modo sin conexión) y pide la portada con
// `cache: 'no-cache'` (siempre comprueba si hay una nueva).
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const dist = process.argv[2] ?? 'dist'; // las pruebas indican otra carpeta
const lista = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? lista(join(dir, f.name)) : [join(dir, f.name)],
  );

// Política de seguridad de contenido (GitHub Pages no deja poner cabeceras: va en un <meta>). Solo se ejecuta el código de la propia
// app, el lector de tickets y el captcha; y solo se puede hablar con la nube de FORJA. Las huellas de los scripts escritos dentro de
// index.html se calculan aquí, así que cambiarlos no exige tocar nada más.
const portada = join(dist, 'index.html');
if (process.env.EXPO_PUBLIC_ENTORNO === 'pruebas') {
  // Entorno de pruebas: nombre e iconos distintos (para tener las dos instaladas sin confundirlas) y fuera de los buscadores.
  const cambiar = (f, pares) => {
    let t = readFileSync(join(dist, f), 'utf8');
    for (const [a, b] of pares) { if (!t.includes(a)) throw new Error(`${f} ha cambiado: no encuentro «${a}».`); t = t.replaceAll(a, b); }
    writeFileSync(join(dist, f), t);
  };
  cambiar('manifest.json', [['"FORJA BETA"', '"FORJA PRUEBAS"']]);
  cambiar('index.html', [['content="FORJA BETA"', 'content="FORJA PRUEBAS"'], ['<title>FORJA BETA</title>', '<title>FORJA PRUEBAS</title>\n    <meta name="robots" content="noindex, nofollow" />']]);
  for (const f of ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) copyFileSync(join(import.meta.dirname, 'entorno-pruebas', f), join(dist, f));
  rmSync(join(dist, 'copias-personales'), { recursive: true, force: true }); // páginas de otra herramienta: solo hacen falta en la web publicada
}
const html = readFileSync(portada, 'utf8').replace(/ *<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '');
const js = lista(join(dist, '_expo')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(f, 'utf8')).join('\n');
const nube = [...new Set(js.match(/https:\/\/[a-z0-9]{20}\.supabase\.co|http:\/\/127\.0\.0\.1:\d+/g) ?? [])];
const huellas = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
// Lector de tickets (src/web.ts): de jsDelivr solo se admite lo que pide esa versión de la librería.
const CDN = 'https://cdn.jsdelivr.net/npm/';
if (js.includes(CDN) && !js.includes(`${CDN}tesseract.js@5.1.1/`)) throw new Error('Ha cambiado la versión del lector de tickets: revisa aquí qué archivos pide.');
const lector = ['tesseract.js@5.1.1/dist/tesseract.min.js', 'tesseract.js@v5.1.1/dist/worker.min.js', 'tesseract.js-core@v5.1.1/'].map((x) => CDN + x);
const csp = {
  'default-src': ["'self'"],
  'script-src': ["'self'", ...huellas, "'wasm-unsafe-eval'", ...lector, 'https://challenges.cloudflare.com'],
  'style-src': ["'self'", "'unsafe-inline'"], // react-native-web escribe sus estilos en la página
  'img-src': ["'self'", 'data:', 'blob:'],
  'media-src': ["'self'", 'blob:'], // la voz grabada del coach se une en el móvil (src/voz.ts)
  'connect-src': ["'self'", 'data:', 'blob:', `${CDN}@tesseract.js-data/spa/`, ...nube],
  'worker-src': ["'self'", 'blob:'],
  'frame-src': ['https://challenges.cloudflare.com'],
  'object-src': ["'none'"],
  'base-uri': ["'none'"],
  'form-action': ["'self'"],
};
const meta = `<meta http-equiv="Content-Security-Policy" content="${Object.entries(csp).map(([k, v]) => `${k} ${v.join(' ')}`).join('; ')}">`;
if (!html.includes('<meta charset="utf-8" />')) throw new Error('index.html ha cambiado: no encuentro dónde poner la política de seguridad.');
writeFileSync(portada, html.replace('<meta charset="utf-8" />', `<meta charset="utf-8" />\n    ${meta}`));

const archivos = lista(dist)
  .map((f) => relative(dist, f).split(sep).join('/'))
  .filter((f) => f !== 'sw.js' && f !== 'version.json' && f !== '.nojekyll' && !f.endsWith('.map') && !f.startsWith('voz/')) // la voz grabada la baja y la guarda solo quien la usa
  .sort();

const huella = createHash('sha256');
for (const f of archivos) huella.update(f).update(readFileSync(join(dist, f)));
const version = `forja-${huella.digest('hex').slice(0, 12)}`;

const sw = `const CACHE = ${JSON.stringify(version)};
const ARCHIVOS = ${JSON.stringify(['./', ...archivos.map((f) => `./${f}`)])};

self.addEventListener('install', (e) => {
  // cache: 'reload' salta la caché HTTP del navegador: así no se guarda una copia antigua de la portada.
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(ARCHIVOS.map((u) => fetch(new Request(u, { cache: 'reload' })).then((r) => { if (!r.ok) throw new Error(u); return c.put(u, r); })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k.startsWith('forja-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // siempre de la red: es el aviso de versión nueva
  if (e.request.mode === 'navigate') {
    // Con mala cobertura la petición no falla: se queda colgada. A los 3 segundos se abre la copia guardada, si la hay.
    const red = fetch(e.request.url, { cache: 'no-cache' });
    const copia = new Promise((r) => setTimeout(r, 3000)).then(() => caches.match('./')).then((r) => r || red);
    e.respondWith(Promise.race([red, copia]).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
`;

writeFileSync(join(dist, 'sw.js'), sw);
const app = JSON.parse(readFileSync('app.json', 'utf8')).expo;
writeFileSync(join(dist, 'version.json'), JSON.stringify({ version: app.version, minima: app.extra?.versionMinima ?? app.version, generado: new Date().toISOString() }) + '\n');
writeFileSync(join(dist, '.nojekyll'), '');
console.log(`Service worker ${version}: ${archivos.length} archivos`);
