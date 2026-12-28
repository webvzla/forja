// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Worker de Cloudflare (`forja-pruebas`, plan gratuito) que sirve https://pruebas.forjagym.app. NO tiene nada que ver con producción,
// que sigue en GitHub Pages. Enseña la compilación que diga el archivo ACTUAL de la rama `web-pruebas` (la sube publicar.mjs) y guarda
// los archivos en KV para no depender de GitHub en cada visita. Para volver a una versión anterior basta con cambiar ACTUAL.
const ORIGEN = 'https://raw.githubusercontent.com/webvzla/forja/web-pruebas/';
const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8', png: 'image/png', webp: 'image/webp', ico: 'image/x-icon', svg: 'image/svg+xml', css: 'text/css; charset=utf-8', md: 'text/plain; charset=utf-8', txt: 'text/plain; charset=utf-8' };
const CABECERAS = {
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
};
const ID = /^[a-z0-9.-]{6,60}$/;
let memoria = { id: null, hasta: 0 };

async function actual(env, ctx) {
  if (memoria.id && Date.now() < memoria.hasta) return memoria.id;
  let id = null;
  try {
    const r = await fetch(`${ORIGEN}ACTUAL?${Math.floor(Date.now() / 30000)}`, { cf: { cacheTtl: 30 } });
    const t = r.ok ? (await r.text()).trim() : '';
    if (ID.test(t)) id = t;
  } catch { /* GitHub no contesta: vale la última conocida */ }
  const guardado = await env.WEB.get('actual');
  if (id && id !== guardado) ctx.waitUntil(env.WEB.put('actual', id));
  memoria = { id: id ?? guardado, hasta: Date.now() + 30000 };
  return memoria.id;
}

async function archivo(env, ctx, id, ruta) {
  const clave = `${id}/${ruta}`;
  const guardado = await env.WEB.get(clave, { type: 'arrayBuffer', cacheTtl: 86400 });
  if (guardado) return guardado;
  const r = await fetch(ORIGEN + clave);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`origen ${r.status}`);
  const datos = await r.arrayBuffer();
  ctx.waitUntil(env.WEB.put(clave, datos, { expirationTtl: 60 * 86400 })); // si caduca, se vuelve a traer
  return datos;
}

const responder = (cuerpo, estado, mas = {}) => new Response(cuerpo, { status: estado, headers: { ...CABECERAS, ...mas } });

export default {
  async fetch(peticion, env, ctx) {
    if (peticion.method !== 'GET' && peticion.method !== 'HEAD') return responder('Método no permitido', 405, { Allow: 'GET, HEAD' });
    let ruta = new URL(peticion.url).pathname.slice(1);
    if (ruta === 'robots.txt') return responder('User-agent: *\nDisallow: /\n', 200, { 'Content-Type': TIPOS.txt });
    if (ruta === '' || ruta.endsWith('/')) ruta += 'index.html';
    if (!/^[\w@.-]+(\/[\w@.-]+)*$/.test(ruta) || ruta.includes('..')) return responder('No encontrado', 404, { 'Content-Type': TIPOS.txt });
    try {
      const id = await actual(env, ctx);
      if (!id) return responder('El entorno de pruebas todavía no tiene ninguna versión.', 503, { 'Content-Type': TIPOS.txt });
      const cache = /^_expo\//.test(ruta) ? 'public, max-age=31536000, immutable' : 'no-cache'; // los de _expo llevan huella en el nombre
      const etiqueta = `"${id}"`;
      const cabeceras = { 'Content-Type': TIPOS[ruta.split('.').pop()] ?? 'application/octet-stream', 'Cache-Control': cache, ETag: etiqueta, 'X-Forja-Version': id };
      if ((peticion.headers.get('If-None-Match') ?? '').includes(etiqueta)) return responder(null, 304, cabeceras);
      const datos = await archivo(env, ctx, id, ruta);
      if (!datos) return responder('No encontrado', 404, { 'Content-Type': TIPOS.txt });
      return responder(peticion.method === 'HEAD' ? null : datos, 200, cabeceras);
    } catch {
      return responder('El entorno de pruebas no está disponible ahora mismo. Inténtalo en un minuto.', 503, { 'Content-Type': TIPOS.txt, 'Retry-After': '60' });
    }
  },
};
