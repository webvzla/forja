// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Compila la web para el ENTORNO DE PRUEBAS y la sube a la rama `web-pruebas`: en menos de un minuto está en
// https://pruebas.forjagym.app (la sirve worker.js). No toca `main` ni la web publicada, y se niega a usar la base de producción.
//   npm run pruebas:publicar                    compila el código actual y lo publica en pruebas
//   npm run pruebas:publicar -- --sin-subir     solo compila (queda en dist-pruebas/entorno)
//   npm run pruebas:publicar -- --volver <id>   vuelve a una compilación anterior de las guardadas
// La dirección y la clave PUBLICABLE de la base de pruebas están en scripts/entorno-pruebas/base.json (son públicas: van en la web).
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const RAIZ = resolve(import.meta.dirname, '../..');
const SALIDA = join(RAIZ, 'dist-pruebas/entorno');
const COPIA = join(RAIZ, 'dist-pruebas/rama-web-pruebas');
const RAMA = 'web-pruebas';
const GUARDADAS = 4;
const args = process.argv.slice(2);
const git = (dir, ...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const fecha = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');

function prepararRama() {
  rmSync(COPIA, { recursive: true, force: true });
  git(RAIZ, 'worktree', 'prune');
  let existe = true;
  try { git(RAIZ, 'fetch', 'origin', `+refs/heads/${RAMA}:refs/remotes/origin/${RAMA}`); } catch { existe = false; }
  if (existe) git(RAIZ, 'worktree', 'add', '--detach', COPIA, `origin/${RAMA}`);
  else {
    git(RAIZ, 'worktree', 'add', '--detach', COPIA);
    git(COPIA, 'checkout', '--orphan', `${RAMA}-nueva`);
    git(COPIA, 'rm', '-rfq', '.');
  }
}
function subir(mensaje) {
  git(COPIA, 'add', '-A', '-f');
  git(COPIA, 'commit', '-q', '-m', mensaje);
  git(COPIA, 'push', 'origin', `HEAD:refs/heads/${RAMA}`);
}

const volver = args.includes('--volver') ? args[args.indexOf('--volver') + 1] : null;
if (volver) {
  prepararRama();
  if (!/^[a-z0-9.-]+$/.test(volver) || !existsSync(join(COPIA, volver, 'index.html'))) throw new Error(`No está guardada. Hay: ${readdirSync(COPIA).filter((x) => existsSync(join(COPIA, x, 'index.html'))).join(', ')}`);
  writeFileSync(join(COPIA, 'ACTUAL'), `${volver}\n`);
  subir(`Entorno de pruebas: vuelve a ${volver}`);
  console.log(`✓ pruebas.forjagym.app volverá a ${volver} en menos de un minuto`);
} else {
  const { url, clave } = JSON.parse(readFileSync(join(import.meta.dirname, 'base.json'), 'utf8'));
  const produccion = readFileSync(join(RAIZ, '.github/workflows/pages.yml'), 'utf8');
  if (url && produccion.includes(url)) throw new Error('base.json apunta a la base de PRODUCCIÓN: aquí solo puede ir la de pruebas.');
  if (/sb_secret|service_role/.test(clave)) throw new Error('base.json lleva una clave secreta: solo puede ir la publicable.');
  rmSync(SALIDA, { recursive: true, force: true });
  const env = { ...process.env, EXPO_NO_TELEMETRY: '1', EXPO_PUBLIC_ENTORNO: 'pruebas', EXPO_PUBLIC_SUPABASE_URL: url, EXPO_PUBLIC_SUPABASE_ANON_KEY: clave, EXPO_PUBLIC_CAPTCHA_SITEKEY: '' };
  execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', SALIDA], { cwd: RAIZ, env, stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });
  execFileSync(process.execPath, ['scripts/pwa.mjs', SALIDA], { cwd: RAIZ, env, stdio: 'inherit' });
  const js = readdirSync(join(SALIDA, '_expo/static/js/web')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(SALIDA, '_expo/static/js/web', f), 'utf8')).join('');
  const refProduccion = produccion.match(/https:\/\/([a-z0-9]{20})\.supabase\.co/)?.[1];
  if (refProduccion && js.includes(refProduccion)) throw new Error('La compilación contiene la dirección de la base de PRODUCCIÓN. No se publica.');
  if (args.includes('--sin-subir')) { console.log(`✓ Compilada en ${SALIDA}`); process.exit(0); }
  const { version } = JSON.parse(readFileSync(join(SALIDA, 'version.json'), 'utf8'));
  const id = `${version}-${fecha()}-${git(RAIZ, 'rev-parse', '--short', 'HEAD')}`;
  prepararRama();
  mkdirSync(join(COPIA, id), { recursive: true });
  cpSync(SALIDA, join(COPIA, id), { recursive: true });
  writeFileSync(join(COPIA, 'ACTUAL'), `${id}\n`);
  writeFileSync(join(COPIA, 'README.md'), 'Compilaciones del entorno de pruebas (pruebas.forjagym.app). Las sube `npm run pruebas:publicar`; no se editan a mano.\n');
  const orden = (x) => x.match(/-(\d{12})-/)?.[1] ?? '';
  const viejas = readdirSync(COPIA).filter((x) => orden(x)).sort((a, b) => orden(b).localeCompare(orden(a))).slice(GUARDADAS);
  for (const x of viejas) rmSync(join(COPIA, x), { recursive: true, force: true });
  subir(`Entorno de pruebas: ${id}`);
  console.log(`✓ ${id} estará en https://pruebas.forjagym.app en menos de un minuto`);
}
git(RAIZ, 'worktree', 'remove', '--force', COPIA);
