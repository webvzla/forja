// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Dónde está Chrome (o Chromium) en este equipo, para las pruebas de navegador. Sirve en Windows, Mac, Linux y en la nube.
// Si no lo encuentra, indícalo con la variable de entorno CHROME.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const deEntorno = () => {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/opt/pw-browsers';
  if (!existsSync(base)) return [];
  return [join(base, 'chromium'), ...readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).map((d) => join(base, d, 'chrome-linux', 'chrome'))];
};

const candidatos = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  ...deEntorno(),
];

export const CHROME = candidatos.find((r) => r && existsSync(r)) ?? '';
if (!CHROME) {
  console.error('No encuentro Chrome. Indica su ruta con la variable de entorno CHROME.');
  process.exit(2);
}
// En un contenedor Linux se entra como administrador y Chrome exige desactivar su aislamiento; en un ordenador normal no se toca.
export const OPCIONES_CHROME = process.platform === 'linux' && process.getuid?.() === 0 ? ['--no-sandbox', '--disable-dev-shm-usage'] : [];
