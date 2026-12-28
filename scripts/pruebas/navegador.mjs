// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Lo común de las pruebas de navegador nuevas: abrir la app en un Chrome propio (perfil vacío, tamaño de móvil), tocar, escribir,
// cortar la red solo hacia la nube simulada y contar aciertos. Sin dependencias: habla con Chrome por su protocolo de depuración.
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

import { CHROME, OPCIONES_CHROME } from './chrome.mjs';

export const API = process.env.FORJA_PRUEBA_API ?? 'http://127.0.0.1:54321';
export const WEB = `${process.env.FORJA_PRUEBA_WEB ?? 'http://127.0.0.1:5189'}/`;
const salida = process.argv[2] ?? '.';
mkdirSync(salida, { recursive: true });
let siguiente = Number(process.env.FORJA_PRUEBA_CDP ?? 9250);
let ok = 0, fallos = 0;
const abiertos = [];
const inicio = Date.now(); // con FORJA_PRUEBA_TRAZA=1 se escribe cada petición a la nube y cuándo sale

export const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export const hasta = async (f, max = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < max) { if (await f()) return Date.now() - t0; await espera(150); } return null; };
export const prueba = (nombre, cond, detalle = '') => {
  if (cond) { ok++; console.log('  ✓', nombre); } else { fallos++; console.log('  ✗', nombre, detalle === '' ? '' : `\n      ${typeof detalle === 'string' ? detalle : JSON.stringify(detalle).slice(0, 500)}`); }
};
export const http = async (ruta, cuerpo) => (await fetch(API + ruta, { method: 'POST', headers: { 'content-type': 'application/json', 'x-prueba': 'si' }, body: JSON.stringify(cuerpo) })).json();
export const sql = (q, params = []) => http('/__prueba/sql', { sql: q, params });
export const nube = async (id) => (await sql('select datos from public.datos_usuario where user_id = $1', [id]))[0]?.datos;
export const cuenta = (correo) => http('/auth/v1/signup', { email: correo, password: 'secreto-de-prueba-1' });
export const escenario = async (nombre) => (await fetch(new URL(`/${nombre}.json`, WEB))).json();

async function pestana(puerto, objetivo, nombre) {
  const ws = new WebSocket(objetivo.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let n = 0; const pend = new Map(); const errores = [];
  let red = 'bien'; // bien · cortada (falla al momento) · muerta (no contesta nunca) · lenta (contesta a los 4 s). Solo hacia la nube.
  const cmd = (method, params = {}) => new Promise((r) => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errores.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    if (d.method === 'Fetch.requestPaused') {
      const { requestId } = d.params;
      if (process.env.FORJA_PRUEBA_TRAZA) console.log(`    · ${((Date.now() - inicio) / 1000).toFixed(1)} s [${nombre}] red ${red}: ${d.params.request.method} ${d.params.request.url.slice(API.length, API.length + 70)}`);
      if (red === 'bien') void cmd('Fetch.continueRequest', { requestId });
      else if (red === 'cortada') void cmd('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' });
      else if (red === 'lenta') setTimeout(() => void cmd('Fetch.continueRequest', { requestId }), 4000);
    }
  };
  await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Fetch.enable', { patterns: [{ urlPattern: `${API}/*` }] });
  await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const js = async (e) => (await cmd('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const donde = (t, i, aria) => `[...document.querySelectorAll(${JSON.stringify(aria ? '[aria-label]' : 'div,span,a,h1,h2,h3')})].filter((e) => ${aria ? 'e.getAttribute("aria-label")' : 'e.children.length === 0 && e.textContent.trim()'} === ${JSON.stringify(t)}).at(${i})`;
  const d = {
    cmd, js, errores,
    red: (x) => { red = x; },
    ir: async (ruta = '') => { await cmd('Page.navigate', { url: new URL(ruta, WEB).href }); },
    recargar: () => cmd('Page.reload'),
    atras: async () => { await js('history.back()'); await espera(450); },
    texto: async () => (await js('document.body?.innerText')) ?? '',
    ve: async (patron, max = 8000) => (await hasta(async () => patron.test(await d.texto()), max)) !== null,
    guardado: async (clave) => js(`localStorage.getItem(${JSON.stringify(clave)})`),
    local: async () => JSON.parse((await d.guardado('mi-gym:v1')) ?? 'null'),
    // Vacía el dispositivo y deja puesto lo que se le diga (texto tal cual u objeto) antes de abrir la app.
    preparar: async (claves) => {
      await d.ir('version.json'); await espera(300);
      const todas = { 'mi-gym:beta-v1': { v: 1, conDatos: true, visto: true }, 'forja:no-instalar': '1', ...claves };
      await js(`localStorage.clear();${Object.entries(todas).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(typeof v === 'string' ? v : JSON.stringify(v))});`).join('')}`);
    },
    // Como si el dispositivo se hubiera usado con esa cuenta; `caducada`, hace más de una hora.
    conSesion: (sesion, datos, { caducada = false, ...otras } = {}) => d.preparar({ 'sb-127-auth-token': { ...sesion, expires_at: Math.floor(Date.now() / 1000) + (caducada ? -600 : 3000) }, 'mi-gym:v1': datos, 'mi-gym:dueno': sesion.user.id, ...otras }),
    clic: async (t, i = 0, aria = false) => {
      if ((await hasta(() => js(`!!(${donde(t, i, aria)})`), 6000)) === null) throw new Error(`no encuentro «${t}»`);
      // Se toca cuando ha dejado de moverse: tocar la pestaña ya abierta, por ejemplo, sube la página poco a poco.
      const [x, y] = await js(`(async () => {
        let antes = null;
        for (let n = 0; n < 40; n++) {
          const e = ${donde(t, i, aria)};
          if (e) {
            e.scrollIntoView({ block: 'center' });
            const r = e.getBoundingClientRect(), ahora = [r.x + r.width / 2, r.y + r.height / 2];
            if (antes && Math.abs(antes[0] - ahora[0]) < 1 && Math.abs(antes[1] - ahora[1]) < 1) return ahora;
            antes = ahora;
          }
          await new Promise((l) => setTimeout(l, 60));
        }
        return antes ?? [0, 0];
      })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
      await espera(500);
    },
    escribir: async (etiqueta, v) => { await js(`(() => { const e = ${donde(etiqueta, 0, true)}; e.scrollIntoView({ block: 'center' }); e.focus(); e.select?.(); })()`); await cmd('Input.insertText', { text: v }); await espera(120); },
    apuntarComida: async (nombre) => {
      await d.clic('Comida', -1);
      await d.escribir('Nombre del alimento', nombre); await d.escribir('Gramos de proteína', '20'); await d.escribir('Calorías', '300');
      await d.clic('Añadir', 0);
    },
    foto: async (f) => { const r = await cmd('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${salida}/${f}.png`, Buffer.from(r.result.data, 'base64')); },
    otraPestana: async () => {
      const o = await (await fetch(`http://127.0.0.1:${puerto}/json/new?about:blank`, { method: 'PUT' })).json();
      const p = await pestana(puerto, o, nombre);
      return p;
    },
  };
  abiertos.push({ d, ws });
  return d;
}

export async function dispositivo(nombre) {
  const puerto = siguiente++;
  const chrome = spawn(CHROME, [...OPCIONES_CHROME, '--headless=new', `--remote-debugging-port=${puerto}`, `--user-data-dir=${salida}/perfil-${nombre}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
  abiertos.push({ chrome });
  let objetivo;
  for (let i = 0; i < 120 && !objetivo; i++) { try { objetivo = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).find((t) => t.type === 'page'); } catch { /* arrancando */ } if (!objetivo) await espera(250); }
  if (!objetivo) throw new Error('Chrome no arranca');
  return pestana(puerto, objetivo, nombre);
}

// Ejecuta los casos (todos a la vez si se pide), cierra los navegadores y sale con el resultado.
export async function pasar(casos, { aLaVez = 3 } = {}) {
  const cola = Object.entries(casos);
  await Promise.all(Array.from({ length: Math.min(aLaVez, cola.length) }, async () => {
    for (let x = cola.shift(); x; x = cola.shift()) try { await x[1](); } catch (e) { prueba(`${x[0]}: la prueba se interrumpió`, false, e.message); }
  }));
  const errores = abiertos.flatMap((x) => x.d?.errores ?? []);
  prueba('sin errores de JavaScript', errores.length === 0, errores.slice(0, 3));
  for (const x of abiertos) { try { x.ws?.close(); } catch { /* ya cerrado */ } x.chrome?.kill(); }
  console.log(`\n${ok} comprobaciones correctas, ${fallos} fallos`);
  process.exit(fallos ? 1 : 0);
}
