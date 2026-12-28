// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// SOLO PRUEBAS. Escribe las capturas, reducidas, en el registro de Actions, para poder verlas sin descargar el archivo comprimido.
// Para recuperarlas de un registro ya descargado: node scripts/pruebas/dispositivos/capturas.mjs --sacar <registro> <carpeta>
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const [a, registro, destino] = process.argv.slice(2);
if (a === '--sacar') {
  mkdirSync(destino, { recursive: true });
  const fotos = {};
  for (const l of readFileSync(registro, 'utf8').split('\n')) { const m = l.match(/@@(\S+)@@([A-Za-z0-9+/=]+)/); if (m) fotos[m[1]] = (fotos[m[1]] ?? '') + m[2]; }
  for (const [n, d] of Object.entries(fotos)) writeFileSync(join(destino, basename(n)), Buffer.from(d, 'base64'));
  console.log(`${Object.keys(fotos).length} capturas en ${destino}`);
} else if (existsSync(a)) {
  for (const f of readdirSync(a).filter((x) => x.endsWith('.png')).sort()) {
    const sale = join(tmpdir(), 'captura.jpg');
    try {
      if (process.platform === 'darwin') execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '45', '--resampleWidth', '400', join(a, f), '--out', sale], { stdio: 'ignore' });
      else execFileSync('convert', [join(a, f), '-resize', '400x', '-quality', '45', sale], { stdio: 'ignore' });
      const nombre = f.replace(/[^\w.-]/g, '_').replace('.png', '.jpg');
      for (const trozo of readFileSync(sale).toString('base64').match(/.{1,3000}/g)) console.log(`@@${nombre}@@${trozo}`);
    } catch (e) { console.log(`sin captura ${f}: ${e.message}`); }
  }
}
