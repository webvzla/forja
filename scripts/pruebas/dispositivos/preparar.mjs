// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// SOLO PRUEBAS. Compila las webs que usa comprobar.mjs, con la sonda dentro:
//   beta2   esta versión, sin cuenta          beta2b  la misma con otro código (como si se publicara un cambio)
//   beta1   la publicada (rama main)          cuenta  esta versión contra la nube SIMULADA de 127.0.0.1:54321
//   node scripts/pruebas/dispositivos/preparar.mjs <carpeta-de-salida> [carpeta-con-la-beta.1]
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { ponerSonda } from './servidor.mjs';

const RAIZ = resolve(import.meta.dirname, '../../..');
const salida = resolve(process.argv[2] ?? 'dist-dispositivos');
const antigua = process.argv[3] && resolve(process.argv[3]);
const VACIO = { EXPO_PUBLIC_SUPABASE_URL: '', EXPO_PUBLIC_SUPABASE_ANON_KEY: '', EXPO_PUBLIC_CAPTCHA_SITEKEY: '' };
const SIMULADO = { ...VACIO, EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'clave-de-prueba' };
mkdirSync(salida, { recursive: true });

const nodo = (carpeta, args, env = {}) => execFileSync(process.execPath, args, { cwd: carpeta, env: { ...process.env, EXPO_NO_TELEMETRY: '1', ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
function compilar(carpeta, nombre, env) {
  const cruda = join(salida, `cruda-${nombre}`);
  rmSync(cruda, { recursive: true, force: true });
  nodo(carpeta, [join(carpeta, 'node_modules/expo/bin/cli'), 'export', '-p', 'web', '--clear', '--output-dir', cruda], env);
  return cruda;
}
const terminar = (carpeta, dist) => nodo(carpeta, ['scripts/pwa.mjs', dist]);

const cruda = compilar(RAIZ, 'beta2', VACIO);
ponerSonda(cruda, join(salida, 'beta2'));
terminar(RAIZ, join(salida, 'beta2'));

// Otra compilación: el código cambia de contenido y de nombre, como al publicar cualquier cambio.
const b = join(salida, 'beta2b');
ponerSonda(cruda, b);
const js = join(b, '_expo/static/js/web');
const viejo = readdirSync(js).find((f) => f.endsWith('.js'));
const nuevo = viejo.replace(/[0-9a-f]{8}/, 'bbbbbbbb');
if (nuevo === viejo) throw new Error(`no entiendo el nombre del código compilado: ${viejo}`);
renameSync(join(js, viejo), join(js, nuevo));
writeFileSync(join(js, nuevo), `${readFileSync(join(js, nuevo), 'utf8')}\nwindow.__compilacion='B';\n`);
writeFileSync(join(b, 'index.html'), readFileSync(join(b, 'index.html'), 'utf8').replaceAll(viejo, nuevo));
terminar(RAIZ, b);

const cuenta = compilar(RAIZ, 'cuenta', SIMULADO);
ponerSonda(cuenta, join(salida, 'cuenta'));
terminar(RAIZ, join(salida, 'cuenta'));

if (antigua) {
  const uno = compilar(antigua, 'beta1', VACIO);
  // La beta.1 no admite otra carpeta en su pwa.mjs: se termina en su `dist` y se copia.
  ponerSonda(uno, join(antigua, 'dist'));
  nodo(antigua, ['scripts/pwa.mjs']);
  rmSync(join(salida, 'beta1'), { recursive: true, force: true });
  cpSync(join(antigua, 'dist'), join(salida, 'beta1'), { recursive: true });
}
for (const f of readdirSync(salida)) if (f.startsWith('cruda-')) rmSync(join(salida, f), { recursive: true, force: true });
console.log(`Webs de prueba en ${salida}: ${readdirSync(salida).join(', ')}`);
