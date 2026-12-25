// Prueba LOCAL de extremo a extremo de abrir FORJA con la sesión iniciada y SIN cobertura (o con una red que no contesta), pasada
// más de una hora desde la última vez (la sesión ha caducado y toca renovarla). Es lo normal en un gimnasio en un sótano.
// Antes la app enseñaba una rueda unos 25 segundos y después la pantalla de entrar, como si no hubiera cuenta.
// NO usa Supabase real ni cuentas reales. Se ejecuta con `npm run pruebas:web -- sin-cobertura`.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { CHROME, OPCIONES_CHROME } from './chrome.mjs';

const API = process.env.FORJA_PRUEBA_API ?? 'http://127.0.0.1:54321';
const WEB = `${process.env.FORJA_PRUEBA_WEB ?? 'http://127.0.0.1:5189'}/`;
const salida = process.argv[2] ?? '.';
mkdirSync(salida, { recursive: true });
let siguiente = Number(process.env.FORJA_PRUEBA_CDP ?? 9250);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0, fallos = 0;
const prueba = (nombre, cond, detalle = '') => {
  if (cond) { ok++; console.log('  ✓', nombre); } else { fallos++; console.log('  ✗', nombre, detalle === '' ? '' : `\n      ${typeof detalle === 'string' ? detalle : JSON.stringify(detalle).slice(0, 500)}`); }
};
const http = async (ruta, cuerpo) => (await fetch(API + ruta, { method: 'POST', headers: { 'content-type': 'application/json', 'x-prueba': 'si' }, body: JSON.stringify(cuerpo) })).json();
const nube = async (id) => (await http('/__prueba/sql', { sql: 'select datos from public.datos_usuario where user_id = $1', params: [id] }))[0]?.datos;
const hasta = async (f, max = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < max) { if (await f()) return Date.now() - t0; await espera(200); } return null; };

async function dispositivo(nombre) {
  const puerto = siguiente++;
  const chrome = spawn(CHROME, [...OPCIONES_CHROME, '--headless=new', `--remote-debugging-port=${puerto}`, `--user-data-dir=${salida}/perfil-${nombre}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
  let objetivo;
  for (let i = 0; i < 60 && !objetivo; i++) { try { objetivo = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).find((t) => t.type === 'page'); } catch { /* arrancando */ } if (!objetivo) await espera(250); }
  const ws = new WebSocket(objetivo.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let n = 0; const pend = new Map(); const errores = [];
  let red = 'bien'; // bien · cortada (falla al momento) · muerta (no contesta nunca) · lenta (contesta a los 4 s)
  const cmd = (method, params = {}) => new Promise((r) => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errores.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    if (d.method === 'Fetch.requestPaused') { // solo se interceptan las peticiones a la nube
      const { requestId } = d.params;
      if (red === 'bien') void cmd('Fetch.continueRequest', { requestId });
      else if (red === 'cortada') void cmd('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' });
      else if (red === 'lenta') setTimeout(() => void cmd('Fetch.continueRequest', { requestId }), 4000);
    }
  };
  await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Fetch.enable', { patterns: [{ urlPattern: `${API}/*` }] });
  await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const js = async (e) => (await cmd('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const d = {
    errores, js,
    red: (x) => { red = x; },
    ir: () => cmd('Page.navigate', { url: WEB }),
    texto: async () => (await js('document.body?.innerText')) ?? '',
    local: async () => JSON.parse((await js(`localStorage.getItem('mi-gym:v1')`)) ?? 'null'),
    // Deja el dispositivo como si se hubiera usado con la cuenta hace más de una hora.
    preparar: async (sesion, datos, caducada = true) => {
      await d.ir(); await espera(2000);
      const s = { ...sesion, expires_at: Math.floor(Date.now() / 1000) + (caducada ? -600 : 3000) };
      await js(`localStorage.clear();${Object.entries({ 'sb-127-auth-token': s, 'mi-gym:v1': datos, 'mi-gym:beta-v1': { v: 1, conDatos: true, visto: true } }).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(JSON.stringify(v))});`).join('')}localStorage.setItem('mi-gym:dueno', ${JSON.stringify(sesion.user.id)});`);
    },
    agua: async () => { // un cambio cualquiera, hecho con la app ya abierta
      await js(`[...document.querySelectorAll('[role=tab]')].find((x) => x.textContent.trim().endsWith('Comida')).click()`); await espera(700);
      await js(`(()=>{const e=document.querySelector('[aria-label="Nombre del alimento"]');e.scrollIntoView({block:'center'});e.focus()})()`); await cmd('Input.insertText', { text: 'Tortilla sin red' });
      for (const [a, v] of [['Gramos de proteína', '20'], ['Calorías', '300']]) { await js(`document.querySelector('[aria-label=${JSON.stringify(a)}]').focus()`); await cmd('Input.insertText', { text: v }); }
      await js(`(()=>{const l=[...document.querySelectorAll('[role=button]')].filter((x)=>x.textContent.trim()==='Añadir');l[0].click()})()`); await espera(500);
    },
    foto: async (f) => { const r = await cmd('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${salida}/${f}.png`, Buffer.from(r.result.data, 'base64')); },
    cerrar: () => { try { ws.close(); } catch { /* ya cerrado */ } chrome.kill(); },
  };
  return d;
}

const demo = await (await fetch(new URL('/demo.json', WEB))).json();
const cuenta = (n) => http('/auth/v1/signup', { email: `cobertura${n}@prueba.local`, password: 'secreto-de-prueba-1' });
const enApp = (d) => async () => /Tu coach/.test(await d.texto());
const enEntrar = async (d) => /Entra en tu cuenta/.test(await d.texto());
const comidas = (x) => JSON.stringify(x?.comida ?? {});
const abiertos = [];
const nuevo = async (n) => { const d = await dispositivo(n); abiertos.push(d); return d; };

async function sinRed(nombre, red, i) {
  const d = await nuevo(red);
  const s = await cuenta(i);
  await d.preparar(s, demo);
  d.red(red);
  await d.ir();
  const t = await hasta(enApp(d), 10000);
  prueba(`${nombre}: la app se abre con tus datos en menos de 3 segundos`, t !== null && t < 3000, { ms: t, pantalla: (await d.texto()).slice(0, 120) });
  await d.agua();
  prueba(`${nombre}: se puede apuntar una comida y queda guardada en el dispositivo`, comidas(await d.local()).includes('Tortilla sin red'));
  return { d, s };
}

try {
  console.log('Sin cobertura y con la red que no contesta (a la vez, en dos dispositivos)');
  const [a, b] = await Promise.all([sinRed('sin cobertura', 'cortada', 1), sinRed('red que no contesta', 'muerta', 2)]);
  await espera(38000); // la renovación de la sesión se rinde a los 25-30 s: aquí es donde antes salía la pantalla de entrar
  for (const [nombre, { d }] of [['sin cobertura', a], ['red que no contesta', b]]) {
    prueba(`${nombre}: pasado medio minuto NO te echa a la pantalla de entrar`, !(await enEntrar(d)) && /Comida/.test(await d.texto()), (await d.texto()).slice(0, 150));
    await d.foto(`pasado-medio-minuto-${nombre.replaceAll(' ', '-')}`);
    d.red('bien');
    await d.js(`window.dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange'))`);
  }
  for (const [nombre, { d, s }] of [['sin cobertura', a], ['red que no contesta', b]]) {
    const t = await hasta(async () => comidas(await nube(s.user.id)).includes('Tortilla sin red'), 75000);
    prueba(`${nombre}: al volver la red se sube solo, sin tocar nada`, t !== null, { segundos: t && Math.round(t / 1000) });
    prueba(`${nombre}: la nube tiene también todos los entrenos`, (await nube(s.user.id))?.sesiones?.length === demo.sesiones.length);
    void d;
  }

  console.log('Red lenta: lo que haces mientras llega la nube no se pierde, y lo de otro dispositivo se incorpora');
  const c = await nuevo('lenta');
  const s3 = await cuenta(3);
  await http('/__prueba/sql', { sql: `insert into public.datos_usuario (user_id, datos, actualizado) values ($1, $2::jsonb, now())`, params: [s3.user.id, JSON.stringify({ ...demo, sesiones: [{ ...demo.sesiones[0], id: 'del-otro-movil', fecha: Date.now() - 7200000 }, ...demo.sesiones] })] });
  await c.preparar(s3, demo);
  c.red('lenta');
  await c.ir();
  await hasta(enApp(c), 10000);
  await c.agua();
  prueba('la comida se apunta antes de que conteste la nube', comidas(await c.local()).includes('Tortilla sin red') && !(await c.local()).sesiones.some((x) => x.id === 'del-otro-movil'));
  c.red('bien');
  const junto = await hasta(async () => { const l = await c.local(); return l.sesiones.some((x) => x.id === 'del-otro-movil') && comidas(l).includes('Tortilla sin red'); }, 30000);
  prueba('después están las dos cosas: tu comida y el entreno del otro móvil', junto !== null);
  const subido = await hasta(async () => { const l = await nube(s3.user.id); return l.sesiones.some((x) => x.id === 'del-otro-movil') && comidas(l).includes('Tortilla sin red'); }, 30000);
  prueba('y en la nube también', subido !== null);

  console.log('Sesión anulada de verdad (p. ej. cuenta borrada desde otro dispositivo)');
  const e = await nuevo('anulada');
  const s4 = await cuenta(4);
  await e.preparar({ ...s4, refresh_token: 'ya-no-vale' }, demo);
  await e.ir();
  prueba('ahí SÍ pide entrar otra vez', (await hasta(() => enEntrar(e), 20000)) !== null, (await e.texto()).slice(0, 150));
  prueba('y los datos del dispositivo siguen en él', (await e.local()).sesiones.length === demo.sesiones.length);
  prueba('sin errores de JavaScript', abiertos.every((d) => d.errores.length === 0), abiertos.flatMap((d) => d.errores).slice(0, 3));
} catch (err) {
  fallos++;
  console.log('  ✗ la prueba se interrumpió:', err.message);
} finally {
  for (const d of abiertos) d.cerrar();
}
console.log(`\n${ok} comprobaciones correctas, ${fallos} fallos`);
process.exit(fallos ? 1 : 0);
