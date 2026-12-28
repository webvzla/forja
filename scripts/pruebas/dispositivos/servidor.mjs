// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// SOLO PRUEBAS. Sirve una web compilada como lo hace GitHub Pages (ETag y diez minutos de caché), se puede «cortar» y cambiar por otra
// compilación, y habla con la sonda (sonda.js) que va dentro de la página.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, extname, join, normalize } from 'node:path';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp', '.css': 'text/css', '.woff2': 'font/woff2' };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// Copia una web recién exportada (antes de pasar scripts/pwa.mjs) y le pone la sonda.
export function ponerSonda(origen, destino) {
  rmSync(destino, { recursive: true, force: true });
  cpSync(origen, destino, { recursive: true });
  cpSync(join(import.meta.dirname, 'sonda.js'), join(destino, 'sonda.js'));
  const f = join(destino, 'index.html');
  const html = readFileSync(f, 'utf8');
  if (!html.includes('<title>')) throw new Error('index.html ha cambiado: no encuentro dónde poner la sonda');
  writeFileSync(f, html.replace('<title>', '<script src="sonda.js"></script>\n    <title>'));
}

export async function servir(puerto, inicial) {
  let dist = inicial;
  let cortado = false;
  let actual = null; // la página que contesta: la última que ha saludado
  let filtro = () => true;
  let n = 0;
  const apuntes = [];
  const ordenes = new Map(); // id -> { codigo, resolver }
  let pendiente = null;
  const leer = (req) => new Promise((r) => { let t = ''; req.on('data', (d) => (t += d)); req.on('end', () => r(t)); });
  const json = (res, x) => { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(x)); };

  async function sonda(ruta, url, req, res) {
    if (ruta === 'hola') { const x = JSON.parse(await leer(req)); if (filtro(x)) actual = x; s.visitas.push(x); return json(res, {}); }
    if (ruta === 'apunte') { apuntes.push({ ...JSON.parse(await leer(req)), cuando: Date.now() }); return json(res, {}); }
    if (ruta.startsWith('respuesta/')) { const r = JSON.parse(await leer(req)); ordenes.get(ruta.slice(10))?.resolver(r); return json(res, {}); }
    if (ruta === 'espera') {
      const yo = url.searchParams.get('yo');
      if (!actual && filtro({ yo, instalada: url.searchParams.get('instalada') === '1' })) actual = { yo, instalada: url.searchParams.get('instalada') === '1' };
      for (const t0 = Date.now(); Date.now() - t0 < 12000 && !res.destroyed; await espera(25)) if (pendiente && actual?.yo === yo) return json(res, { id: pendiente });
      return res.destroyed ? undefined : json(res, {});
    }
    const id = ruta.match(/^orden\/(\w+)\.js$/)?.[1];
    if (id && ordenes.has(id)) { if (pendiente === id) pendiente = null; res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }); return res.end(`__sonda.hacer(${JSON.stringify(id)}, async function () { return (${ordenes.get(id).codigo}\n); });`); }
    if (ruta.startsWith('muestras/')) { const m = join(import.meta.dirname, 'muestras', basename(ruta)); if (existsSync(m)) { res.writeHead(200, { 'Content-Type': MIME[extname(m)], 'Cache-Control': 'no-store' }); return res.end(readFileSync(m)); } }
    if (ruta === 'calibrar.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end('<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>html,body{height:100%;margin:0;background:#0E0F13;color:#fff;overflow:hidden;font:16px system-ui}</style><script src="/sonda.js"></script><p style="padding:80px 20px">Calibrando…'); }
    res.writeHead(404); res.end();
  }

  const servidor = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/__sonda/')) return void sonda(url.pathname.slice(9), url, req, res).catch(() => res.destroy());
    if (cortado) return req.socket.destroy(); // como si no hubiera red: la petición falla
    let ruta = decodeURIComponent(url.pathname);
    if (ruta.endsWith('/')) ruta += 'index.html';
    const f = normalize(join(dist, ruta));
    if (!f.startsWith(dist) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end('no'); }
    const cuerpo = readFileSync(f);
    const etag = `"${createHash('sha1').update(cuerpo).digest('hex')}"`;
    const cabeceras = { 'Cache-Control': 'max-age=600', ETag: etag, 'Content-Type': MIME[extname(f)] ?? 'application/octet-stream' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, cabeceras); return res.end(); }
    res.writeHead(200, cabeceras);
    res.end(cuerpo);
  });
  const escuchar = () => new Promise((r, mal) => servidor.once('error', mal).listen(puerto, r));
  await escuchar();

  const s = {
    puerto,
    visitas: [],
    apuntes,
    de: (tipo) => apuntes.filter((x) => x.tipo === tipo).map((x) => x.valor),
    poner: (d) => { dist = d; },
    cortar: (si = true) => { cortado = si; },
    // Apaga el servidor de verdad (ni siquiera la sonda contesta).
    apagar: () => new Promise((r) => { actual = null; servidor.close(r); servidor.closeAllConnections(); }),
    encender: escuchar,
    // A partir de ahora solo se escucha a las páginas que cumplan esto (p. ej. la app instalada y no la pestaña de Safari).
    escucharA: (f) => { filtro = f; if (actual && !f(actual)) actual = null; },
    // Espera a que se abra (o se recargue) una página después de hacer `accion`.
    nueva: async (accion, max = 45000) => {
      const antes = s.visitas.length;
      await accion();
      for (const t0 = Date.now(); Date.now() - t0 < max; await espera(100)) if (s.visitas.slice(antes).some(filtro)) return true;
      throw new Error('la página no se ha abierto');
    },
    js: async (codigo, max = 30000) => {
      const id = `o${++n}`;
      const r = await new Promise((resolver, mal) => {
        ordenes.set(id, { codigo, resolver });
        pendiente = id;
        const otra = setInterval(() => { if (!pendiente && ordenes.has(id)) pendiente = id; else if (!ordenes.has(id)) clearInterval(otra); }, 9000);
        otra.unref();
        setTimeout(() => mal(new Error(`la página no contesta: ${codigo.slice(0, 80)}`)), max).unref();
      }).finally(() => { ordenes.delete(id); if (pendiente === id) pendiente = null; });
      if (r.e) throw new Error(`en la página: ${r.e.slice(0, 300)} ← ${codigo.slice(0, 100)}`);
      return r.v;
    },
    cerrar: () => { servidor.closeAllConnections(); servidor.close(); },
  };
  return s;
}
