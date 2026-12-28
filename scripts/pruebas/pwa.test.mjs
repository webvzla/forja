// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Lo que miran iPhone y Android para instalar FORJA en la pantalla de inicio: el manifest, los iconos y las etiquetas de index.html.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';

const publico = join(import.meta.dirname, '../../public');
const manifest = JSON.parse(readFileSync(join(publico, 'manifest.json'), 'utf8'));
const html = readFileSync(join(publico, 'index.html'), 'utf8');

// Lee un PNG de 8 bits sin dependencias: tamaño, si tiene transparencia y sus puntos.
function png(archivo) {
  const b = readFileSync(join(publico, archivo));
  let ancho, alto, color;
  const datos = [];
  let trns = false;
  for (let i = 8; i < b.length; ) {
    const n = b.readUInt32BE(i), tipo = b.toString('latin1', i + 4, i + 8), d = b.subarray(i + 8, i + 8 + n);
    if (tipo === 'IHDR') { ancho = d.readUInt32BE(0); alto = d.readUInt32BE(4); color = d[9]; assert.equal(d[8], 8); }
    if (tipo === 'tRNS') trns = true;
    if (tipo === 'IDAT') datos.push(d);
    i += 12 + n;
  }
  const alfa = trns || color === 4 || color === 6;
  const canales = { 2: 3, 6: 4 }[color];
  const puntos = () => {
    const r = inflateSync(Buffer.concat(datos)), fila = ancho * canales;
    let antes = Buffer.alloc(fila);
    return Array.from({ length: alto }, (_, y) => {
      const f = r[y * (fila + 1)], l = Buffer.from(r.subarray(y * (fila + 1) + 1, (y + 1) * (fila + 1)));
      for (let x = 0; x < fila; x++) {
        const a = x >= canales ? l[x - canales] : 0, u = antes[x], c = x >= canales ? antes[x - canales] : 0, q = a + u - c;
        const paeth = Math.abs(q - a) <= Math.abs(q - u) && Math.abs(q - a) <= Math.abs(q - c) ? a : Math.abs(q - u) <= Math.abs(q - c) ? u : c;
        l[x] = (l[x] + [0, a, u, (a + u) >> 1, paeth][f]) & 255;
      }
      antes = l;
      return l;
    });
  };
  return { ancho, alto, alfa, canales, puntos };
}

test('el manifest tiene lo que piden Chrome y Safari para instalarla', () => {
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name && manifest.short_name && manifest.short_name.length <= 12, 'el nombre corto cabe debajo del icono');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.id, './', 'si cambia, los móviles la toman por otra app y la instalada deja de actualizarse');
  assert.match(manifest.background_color, /^#[0-9A-F]{6}$/i);
  assert.match(manifest.theme_color, /^#[0-9A-F]{6}$/i);
  assert.equal(manifest.lang, 'es');
});

test('los iconos existen, miden lo que dicen y no son transparentes', () => {
  const tamanos = manifest.icons.filter((x) => !x.purpose).map((x) => x.sizes);
  assert.deepEqual(tamanos.sort(), ['192x192', '512x512']);
  for (const x of manifest.icons) {
    assert.ok(existsSync(join(publico, x.src)), x.src);
    const p = png(x.src);
    assert.equal(`${p.ancho}x${p.alto}`, x.sizes, x.src);
    assert.equal(p.alfa, false, `${x.src} tiene transparencia`);
  }
});

test('el icono de Android (maskable) cabe en el círculo que nunca se recorta', () => {
  const x = manifest.icons.find((i) => i.purpose === 'maskable');
  assert.ok(x, 'falta el icono maskable: Android enseñaría el normal encogido dentro de un círculo blanco');
  const p = png(x.src), centro = (p.ancho - 1) / 2;
  let radio = 0;
  p.puntos().forEach((fila, y) => { for (let i = 0; i < p.ancho; i++) if (fila[i * p.canales] > 100) radio = Math.max(radio, Math.hypot(i - centro, y - centro)); });
  assert.ok(radio > p.ancho * 0.3 && radio <= p.ancho * 0.4, `el dibujo llega a ${Math.round(radio)} px del centro y el límite es ${Math.floor(p.ancho * 0.4)}`);
});

test('iPhone: icono de 180 px sin transparencia y etiquetas de app a pantalla completa', () => {
  const p = png('apple-touch-icon.png');
  assert.deepEqual([p.ancho, p.alto, p.alfa], [180, 180, false]);
  assert.match(html, /<link rel="apple-touch-icon" href="apple-touch-icon\.png"/);
  assert.match(html, /<link rel="manifest" href="manifest\.json"/);
  assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
  assert.match(html, /name="apple-mobile-web-app-status-bar-style" content="black-translucent"/);
  assert.match(html, /name="apple-mobile-web-app-title" content="FORJA BETA"/);
  assert.match(html, /viewport-fit=cover/, 'sin esto las zonas seguras del iPhone valen 0');
  assert.doesNotMatch(html, /user-scalable=no|maximum-scale=1/, 'no se quita el zoom a quien lo necesita');
});
