// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// TODAS las pruebas de navegador con un solo comando, en Windows, Mac, Linux o la nube. Compila la web en sus variantes, levanta un
// servidor web y un Supabase SIMULADO distintos para cada batería (así pueden ir a la vez) y resume el resultado.
// NO usa Supabase real, ni cuentas reales, ni la web publicada: todo ocurre en 127.0.0.1.
//   npm run pruebas:web                     todas
//   npm run pruebas:web -- interfaz fase3   solo esas
//   npm run pruebas:web -- --sin-compilar   reutiliza la última compilación (solo si no has cambiado el código)
// Los registros y capturas quedan en dist-pruebas/ (fuera de Git). Necesita `npm ci` aquí y en supabase/pruebas.
import { spawn } from 'node:child_process';
import { cpSync, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

import { CHROME } from './chrome.mjs';
import { escenarios } from './escenarios.mjs';

const RAIZ = resolve(import.meta.dirname, '../..');
const TRABAJO = join(RAIZ, 'dist-pruebas');
const PUERTO_SIMULADO = 54321; // el que queda escrito dentro de la web compilada; cada batería lo cambia por el suyo
const args = process.argv.slice(2);
const sinCompilar = args.includes('--sin-compilar');
const pedidas = args.filter((a) => !a.startsWith('--'));
const A_LA_VEZ = Number(process.env.FORJA_PRUEBA_A_LA_VEZ ?? 4);

const SIMULADO = { EXPO_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${PUERTO_SIMULADO}`, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'clave-de-prueba' };
const VACIO = { EXPO_PUBLIC_SUPABASE_URL: '', EXPO_PUBLIC_SUPABASE_ANON_KEY: '', EXPO_PUBLIC_CAPTCHA_SITEKEY: '' };
const VARIANTES = {
  sincuenta: VACIO,
  simulado: { ...VACIO, ...SIMULADO },
  captcha: { ...VACIO, ...SIMULADO, EXPO_PUBLIC_CAPTCHA_SITEKEY: '1x00000000000000000000AA' },
};
// Los puertos van por debajo de 32768: a partir de ahí el sistema los reparte al azar y alguna vez uno estaría ocupado.
// [nombre, variante de la web, argumentos después de la carpeta de salida]
const BATERIAS = [
  ['retirada', 'simulado', () => ['R1,R2,R3'], 'retirada-1'],
  ['retirada', 'simulado', () => ['R4,R5,R6'], 'retirada-2'],
  ['sin-cobertura', 'simulado'],
  ['robustez', 'simulado'],
  ['fase2', 'simulado'],
  ['consentimiento', 'simulado'],
  ['dispositivos', 'simulado', (dist) => [dist]],
  ['adjuntos', 'simulado'],
  ['captcha', 'captcha'],
  ['interfaz', 'sincuenta', (_d, puerto) => [String(puerto)]],
  ['fase3', 'sincuenta'],
  ['primer-uso', 'sincuenta', (_d, puerto) => [String(puerto)]],
  ['cuenta', 'simulado'],
  ['entorno', 'simulado'],
  ['apodo', 'simulado'],
].map(([guion, variante, extra, nombre = guion], i) => ({ guion, variante, extra: extra ?? (() => []), nombre, web: 15200 + i, api: 15400 + i, cdp: 19000 + i * 50 }));

// Cada proceso va en su propio grupo: al acabar (o al interrumpir esto) se cierra el grupo entero. Si no, una batería que se corta a
// medias deja su Chrome abierto y la siguiente se conecta a ese Chrome viejo, con fallos que no tienen explicación.
const enWindows = process.platform === 'win32';
const vivos = new Set();
const cerrarGrupo = (p) => {
  vivos.delete(p);
  try { if (enWindows) p.kill(); else process.kill(-p.pid, 'SIGKILL'); } catch { /* ya no queda nada */ }
};
const lanzar = (cmd, a, opciones) => { const p = spawn(cmd, a, { cwd: RAIZ, detached: !enWindows, ...opciones }); vivos.add(p); return p; };
process.on('exit', () => { for (const p of vivos) cerrarGrupo(p); });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));

const correr = (cmd, a, opciones, registro) =>
  new Promise((r) => {
    const p = lanzar(cmd, a, { ...opciones, stdio: ['ignore', 'pipe', 'pipe'] });
    const f = createWriteStream(registro);
    let texto = '';
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { texto += d; f.write(d); });
    p.on('close', (codigo) => { cerrarGrupo(p); f.end(); r({ codigo, texto }); });
  });

async function compilar(variante) {
  const destino = join(TRABAJO, `web-${variante}`);
  if (sinCompilar && existsSync(join(destino, 'index.html'))) return destino;
  rmSync(destino, { recursive: true, force: true });
  const env = { ...process.env, ...VARIANTES[variante], EXPO_NO_TELEMETRY: '1' };
  const registro = join(TRABAJO, `compilar-${variante}.log`);
  const a = await correr(process.execPath, [join(RAIZ, 'node_modules/expo/bin/cli'), 'export', '-p', 'web', '--output-dir', destino], { env }, registro);
  const b = a.codigo ? a : await correr(process.execPath, ['scripts/pwa.mjs', destino], { env }, `${registro}.pwa`);
  if (b.codigo) throw new Error(`no compila la variante «${variante}» (ver ${registro})\n${b.texto.slice(-1500)}`);
  // La caché de Metro podría colar los valores de otra variante: se comprueba que lleva los suyos y no otros.
  const js = readdirSync(join(destino, '_expo/static/js/web')).map((f) => readFileSync(join(destino, '_expo/static/js/web', f), 'utf8')).join('');
  if (js.includes(SIMULADO.EXPO_PUBLIC_SUPABASE_URL) !== (variante !== 'sincuenta') || js.includes('1x00000000000000000000AA') !== (variante === 'captcha')) throw new Error(`la variante «${variante}» se ha compilado con los valores de otra`);
  return destino;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp', '.css': 'text/css', '.woff2': 'font/woff2' };
// Sirve la misma web en la raíz (como forjagym.app) y en /forja/ (como la dirección antigua), más los datos de prueba /<nombre>.json.
function servir(dist, { web: puerto, api, guion }) {
  return new Promise((r) => {
    const s = createServer((req, res) => {
      const url = new URL(req.url, 'http://x');
      const esc = url.pathname.match(/^\/([\w-]+)\.json$/)?.[1];
      if (esc && Object.hasOwn(escenarios, esc)) { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(escenarios[esc](guion))); }
      let ruta = decodeURIComponent(url.pathname).replace(/^\/forja(?=\/|$)/, '') || '/';
      if (ruta.endsWith('/')) ruta += 'index.html';
      const f = normalize(join(dist, ruta));
      if (!f.startsWith(dist) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end('no'); }
      res.writeHead(200, { 'Content-Type': MIME[extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
      const cuerpo = readFileSync(f);
      res.end(['.js', '.html'].includes(extname(f)) ? cuerpo.toString('utf8').replaceAll(`127.0.0.1:${PUERTO_SIMULADO}`, `127.0.0.1:${api}`) : cuerpo);
    }).listen(puerto, () => r(s));
  });
}

async function simulado(puerto) {
  const p = lanzar(process.execPath, ['supabase/pruebas/servidor-simulado.mjs', String(puerto)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r, mal) => { p.stdout.once('data', r); p.once('exit', () => mal(new Error('no arranca el Supabase simulado: ¿has hecho `npm ci` en supabase/pruebas?'))); });
  return p;
}

// Un puerto ocupado por otra ejecución mezclaría las dos: mejor parar y decirlo.
const libre = (puerto) => new Promise((r) => { const s = createServer().once('error', () => r(false)).listen(puerto, '127.0.0.1', () => s.close(() => r(true))); });

async function ejecutar(b, dist) {
  for (const puerto of [b.web, b.api, b.cdp]) if (!(await libre(puerto))) { console.log(`✗ ${b.nombre}: el puerto ${puerto} está ocupado. ¿Hay otras pruebas en marcha?`); return { bien: 0, mal: 1 }; }
  const salida = join(TRABAJO, b.nombre);
  rmSync(salida, { recursive: true, force: true });
  mkdirSync(salida, { recursive: true });
  // Copia propia: alguna batería cambia version.json para simular una versión nueva.
  const web = join(salida, 'web');
  cpSync(dist, web, { recursive: true });
  const s = await servir(web, b);
  const nube = b.variante === 'sincuenta' ? null : await simulado(b.api);
  const t0 = Date.now();
  const env = { ...process.env, CHROME, FORJA_PRUEBA_WEB: `http://127.0.0.1:${b.web}`, FORJA_PRUEBA_API: `http://127.0.0.1:${b.api}`, FORJA_PRUEBA_CDP: String(b.cdp) };
  const r = await correr(process.execPath, ['--import', './scripts/pruebas/registrar.mjs', `scripts/pruebas/e2e-${b.guion}.mjs`, salida, ...b.extra(web, b.web)], { env }, join(TRABAJO, `${b.nombre}.log`));
  if (nube) cerrarGrupo(nube);
  s.closeAllConnections();
  s.close();
  const bien = (r.texto.match(/^\s*✓/gm) ?? []).length;
  const mal = r.texto.split('\n').filter((l) => /^\s*✗/.test(l));
  console.log(`${r.codigo ? '✗' : '✓'} ${b.nombre}: ${bien} correctas, ${mal.length} fallos (${Math.round((Date.now() - t0) / 1000)} s)`);
  for (const l of mal) console.log(`   ${l.trim().slice(0, 300)}`);
  if (r.codigo && !mal.length) console.log(r.texto.slice(-1200));
  return { bien, mal: r.codigo && !mal.length ? 1 : mal.length };
}

mkdirSync(TRABAJO, { recursive: true });
const lista = BATERIAS.filter((b) => !pedidas.length || pedidas.includes(b.guion) || pedidas.includes(b.nombre));
if (!lista.length) { console.error(`No conozco «${pedidas.join(', ')}». Hay: ${BATERIAS.map((b) => b.nombre).join(', ')}`); process.exit(2); }
const webs = {};
for (const v of new Set(lista.map((b) => b.variante))) { console.log(`Compilando la web «${v}»…`); webs[v] = await compilar(v); }
const cola = [...lista];
const total = { bien: 0, mal: 0 };
await Promise.all(Array.from({ length: Math.min(A_LA_VEZ, cola.length) }, async () => {
  for (let b = cola.shift(); b; b = cola.shift()) { const r = await ejecutar(b, webs[b.variante]); total.bien += r.bien; total.mal += r.mal; }
}));
console.log(`\n${lista.length} baterías · ${total.bien} comprobaciones correctas · ${total.mal} fallos · registros en dist-pruebas/`);
process.exit(total.mal ? 1 : 0);
