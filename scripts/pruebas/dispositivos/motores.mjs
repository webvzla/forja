// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// SOLO PRUEBAS. Los «dedos» de cada dispositivo: abrir una dirección, tocar, escribir con su teclado y hacer una foto de la pantalla.
//   · iphone: simulador de iOS con el Safari normal (sin modo de automatización). Toca y escribe WebDriverAgent, como un dedo.
//   · android: emulador con Chrome. Toca y escribe `adb shell input`.
//   · safari (macOS) y webkitgtk (Linux): WebDriver del propio navegador.
import { Buffer } from 'node:buffer';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

export const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export const hasta = async (f, max = 20000, cada = 200) => { for (const t0 = Date.now(); Date.now() - t0 < max; await espera(cada)) { const v = await f(); if (v) return v; } return null; };
const orden = (cmd, args, opciones = {}) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opciones });

async function pedir(base, metodo, ruta, cuerpo) {
  const r = await fetch(base + ruta, { method: metodo, headers: { 'content-type': 'application/json' }, ...(metodo === 'POST' ? { body: JSON.stringify(cuerpo ?? {}) } : {}) });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { throw new Error(`${ruta}: ${t.slice(0, 200)}`); }
  if (!r.ok) throw new Error(`${ruta}: ${j.value?.error ?? r.status} ${String(j.value?.message ?? '').slice(0, 300)}`);
  return j;
}

// ---------- WebDriver (WebKitGTK y Safari de macOS) ----------
async function webdriver(nombre, programa, args, puerto, capacidades, salida) {
  const p = spawn(programa, args, { stdio: 'inherit' });
  const base = `http://127.0.0.1:${puerto}`;
  if (!(await hasta(() => fetch(`${base}/status`).then((r) => r.ok, () => false), 20000))) throw new Error(`${programa} no arranca`);
  const { value } = await pedir(base, 'POST', '/session', { capabilities: { alwaysMatch: capacidades } });
  const s = `/session/${value.sessionId}`;
  await pedir(base, 'POST', `${s}/window/rect`, { width: 430, height: 900 }).catch((e) => console.log('  (no se puede cambiar el tamaño de la ventana:', e.message, ')'));
  return {
    nombre, tactil: false,
    version: `${value.capabilities.browserName} ${value.capabilities.browserVersion} · ${value.capabilities.platformName}`,
    abrir: (url) => pedir(base, 'POST', `${s}/url`, { url }),
    // En estos la posición ya es la de la página.
    tocar: async (x, y) => { await pedir(base, 'POST', `${s}/actions`, { actions: [{ type: 'pointer', id: 'raton', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', duration: 0, origin: 'viewport', x: Math.round(x), y: Math.round(y) }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 30 }, { type: 'pointerUp', button: 0 }] }] }); },
    teclear: async (texto) => { await pedir(base, 'POST', `${s}/actions`, { actions: [{ type: 'key', id: 'teclado', actions: [...texto].flatMap((c) => [{ type: 'keyDown', value: c }, { type: 'keyUp', value: c }]) }] }); },
    foto: async (f) => { const r = await pedir(base, 'GET', `${s}/screenshot`); writeFileSync(`${salida}/${f}.png`, Buffer.from(r.value, 'base64')); },
    cerrar: async () => { await pedir(base, 'DELETE', s).catch(() => {}); p.kill(); },
  };
}

// ---------- iPhone (simulador) ----------
async function iphone(salida) {
  const id = process.env.SIMULADOR;
  const simctl = (...a) => orden('xcrun', ['simctl', ...a]);
  const base = `http://127.0.0.1:${process.env.WDA_PUERTO ?? 8100}`;
  const abrirSesion = async () => { const r = await pedir(base, 'POST', '/session', { capabilities: { alwaysMatch: { shouldWaitForQuiescence: false } } }); return `/session/${r.sessionId ?? r.value.sessionId}`; };
  let s = await abrirSesion();
  await pedir(base, 'POST', `${s}/appium/settings`, { settings: { snapshotMaxDepth: 62, animationCoolOffTimeout: 0, waitForIdleTimeout: 0 } }).catch((e) => console.log('  (ajustes de WebDriverAgent:', e.message, ')'));
  let origen = { x: 0, y: 0 };
  const post = (ruta, cuerpo) => pedir(base, 'POST', s + ruta, cuerpo);
  const buscar = async (usando, valor) => (await post('/elements', { using: usando, value: valor })).value.map((x) => x.ELEMENT ?? Object.values(x)[0]);
  const d = {
    nombre: 'iphone', tactil: true, simctl,
    version: `${process.env.SIMULADOR_NOMBRE ?? 'iPhone'} (simulador)`,
    abrir: async (url) => { simctl('openurl', id, url); },
    escala: 1,
    origen: (o) => { if (o) origen = o; return origen; },
    tocar: (x, y) => d.tocarPantalla(x + origen.x, y + origen.y),
    // El simulador se queda a veces sin contestar al primer toque: se repite una vez, no más.
    tocarPantalla: async (x, y) => { await post('/wda/tap', { x, y }).catch(async (e) => { if (!/stale element|timed out/.test(e.message)) throw e; console.log('    · el simulador no contestó a un toque: se repite'); await espera(2000); await post('/wda/tap', { x, y }); }); },
    arrastrar: async (x1, y1, x2, y2, segundos = 0.2) => { await post('/wda/dragfromtoforduration', { fromX: x1, fromY: y1, toX: x2, toY: y2, duration: segundos }); },
    teclear: async (texto) => { await post('/wda/keys', { value: [...texto] }); },
    foto: async (f) => { simctl('io', id, 'screenshot', `${salida}/${f}.png`); try { orden('sips', ['-Z', '1100', `${salida}/${f}.png`], { stdio: 'ignore' }); } catch { /* se queda grande */ } },
    tamano: async () => (await pedir(base, 'GET', `${s}/window/size`)).value,
    inicio: async () => { await pedir(base, 'POST', '/wda/homescreen'); await espera(1500); },
    traer: async (bundleId) => { await post('/wda/apps/activate', { bundleId }); await espera(1200); },
    terminar: (bundleId) => post('/wda/apps/terminate', { bundleId }),
    enPrimerPlano: async () => (await pedir(base, 'GET', `${s}/wda/activeAppInfo`)).value,
    volver: () => d.traer('com.apple.mobilesafari'), // a la app, después de `inicio`; instalada, se toca su icono (instalar.mjs)
    cerrarApp: () => d.terminar('com.apple.mobilesafari'),
    reabrir: (url) => d.abrir(url),
    // Los nombres de todo lo que se ve, para contar qué enseña el sistema.
    etiquetas: async (tipos = 'Button|Cell|StaticText|MenuItem|Icon') => [...new Set([...(await d.arbol()).matchAll(new RegExp(`^\\W*(?:${tipos}), [^\\n]*?label: '([^'\\n]+)'`, 'gm'))].map((x) => x[1].slice(0, 50)))],
    // Lo que se ve en pantalla según iOS (menús del sistema incluidos): para tocar lo que no es de la página.
    nativo: async (predicado, max = 8000) => (await hasta(async () => (await buscar('predicate string', predicado).catch(() => []))[0], max, 500)) ?? null,
    nativos: (predicado) => buscar('predicate string', predicado),
    rect: async (e) => (await pedir(base, 'GET', `${s}/element/${e}/rect`)).value,
    nombreDe: async (e) => (await pedir(base, 'GET', `${s}/element/${e}/attribute/label`)).value,
    tipoDe: async (e) => (await pedir(base, 'GET', `${s}/element/${e}/attribute/type`)).value,
    clicNativo: async (e) => { await post(`/element/${e}/click`); await espera(900); },
    pulsar: async (e) => { const r = await d.rect(e); await d.tocarPantalla(r.x + r.width / 2, r.y + r.height / 2); await espera(900); },
    // Busca y toca lo que cumpla el predicado; si se está moviendo o desaparece mientras tanto, lo vuelve a intentar.
    // `porElemento`: en las hojas de iOS 26 y 27 la posición que da el sistema no es la que se ve; ahí se toca el propio elemento.
    pulsarNativo: async (predicado, max = 8000, porElemento = false) => {
      for (let i = 0; i < 4; i++) {
        const e = await d.nativo(predicado, i ? 2000 : max);
        if (!e) return false;
        try { let a = await d.rect(e); for (let n = 0; n < 6; n++) { await espera(300); const b = await d.rect(e); if (a.x === b.x && a.y === b.y) break; a = b; } await (porElemento ? d.clicNativo(e) : d.pulsar(e)); return true; } catch (x) { if (!/stale/.test(x.message)) throw x; }
      }
      return false;
    },
    arbol: async () => (await pedir(base, 'GET', `${s}/source?format=description`)).value,
    girar: async (o) => { await post('/orientation', { orientation: o }); await espera(1500); },
    sesionNueva: async () => { s = await abrirSesion(); },
    cerrar: async () => { await pedir(base, 'DELETE', s).catch(() => {}); },
  };
  return d;
}

// ---------- Android (emulador) ----------
async function android(salida) {
  const adb = (...a) => orden('adb', a);
  const sh = (...a) => orden('adb', ['shell', ...a]).trim();
  const paquete = 'com.android.chrome';
  // El emulador va justo de fuerzas: sus avisos de «… no responde» tapan la página y se quedan con los toques.
  sh('settings', 'put', 'global', 'hide_error_dialogs', '1');
  sh('am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS');
  let escala = 1, origen = { x: 0, y: 0 };
  // Protocolo de depuración de Chrome: solo para lo que la página no puede preguntar (criterios de instalación, manifest).
  const cdp = async (metodo, params = {}, que = (t) => t.type === 'page') => {
    adb('forward', 'tcp:9222', 'localabstract:chrome_devtools_remote');
    const lista = await (await fetch('http://127.0.0.1:9222/json')).json();
    const t = lista.find(que);
    if (!t) throw new Error('Chrome no enseña ninguna página por depuración');
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((r, mal) => { ws.onopen = r; ws.onerror = () => mal(new Error('sin depuración')); });
    const r = await new Promise((ok) => { ws.onmessage = (m) => { const x = JSON.parse(m.data); if (x.id === 1) ok(x); }; ws.send(JSON.stringify({ id: 1, method: metodo, params })); });
    ws.close();
    if (r.error) throw new Error(`${metodo}: ${r.error.message}`);
    return r.result;
  };
  const d = {
    nombre: 'android', tactil: true, adb, sh, cdp,
    version: `Android ${sh('getprop', 'ro.build.version.release')} (API ${sh('getprop', 'ro.build.version.sdk')}) · Chrome ${sh('dumpsys', 'package', paquete).match(/versionName=(\S+)/)?.[1]}`,
    abrir: async (url) => { sh('am', 'start', '-a', 'android.intent.action.VIEW', '-d', `'${url}'`, '-p', paquete, '--ez', 'create_new_tab', 'false'); },
    origen: (o, e) => { if (o) { origen = o; escala = e ?? escala; } return origen; },
    get escala() { return escala; },
    tocar: (x, y) => d.tocarPantalla(x * escala + origen.x, y * escala + origen.y),
    tocarPantalla: async (x, y) => { sh('input', 'tap', String(Math.round(x)), String(Math.round(y))); },
    arrastrar: async (x1, y1, x2, y2, segundos = 0.2) => { sh('input', 'swipe', ...[x1, y1, x2, y2, segundos * 1000].map((v) => String(Math.round(v)))); },
    teclear: async (texto) => { sh('input', 'text', `'${texto.replaceAll(' ', '%s')}'`); },
    tecla: async (k) => { sh('input', 'keyevent', String(k)); await espera(500); },
    foto: async (f) => { writeFileSync(`${salida}/${f}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 })); try { orden('mogrify', ['-resize', 'x1100', `${salida}/${f}.png`], { stdio: 'ignore' }); } catch { /* se queda grande */ } },
    tamano: async () => { const [, w, h] = sh('wm', 'size').match(/(\d+)x(\d+)/); return { width: +w, height: +h }; },
    inicio: () => d.tecla(3),
    tecladoALaVista: () => /mInputShown=true/.test(sh('dumpsys', 'input_method')),
    // Lo que se ve en pantalla según Android: [{ texto, x, y }]
    arbol: async () => { sh('uiautomator', 'dump', '/sdcard/v.xml'); return sh('cat', '/sdcard/v.xml'); },
    nativo: async (patron, max = 8000) => (await hasta(async () => {
      const xml = await d.arbol().catch(() => '');
      for (const m of xml.matchAll(/<node [^>]*?>/g)) {
        const t = m[0].match(/ text="([^"]*)"/)?.[1] || m[0].match(/content-desc="([^"]*)"/)?.[1] || '';
        const b = m[0].match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
        if (t && patron.test(t) && b) return { texto: t, x: (+b[1] + +b[3]) / 2, y: (+b[2] + +b[4]) / 2 };
      }
      return null;
    }, max, 700)) ?? null,
    pulsar: async (e) => { await d.tocarPantalla(e.x, e.y); await espera(900); },
    volver: async () => { sh('am', 'start', '-n', 'com.android.chrome/com.google.android.apps.chrome.Main'); await espera(1200); },
    cerrarApp: async () => { sh('am', 'force-stop', paquete); },
    reabrir: (url) => d.abrir(url),
    etiquetas: async () => [...new Set([...(await d.arbol()).matchAll(/(?: text|content-desc)="([^"]+)"/g)].map((x) => x[1].slice(0, 50)))],
    enPrimerPlano: async () => sh('dumpsys', 'activity', 'activities').match(/(?:topResumedActivity|mResumedActivity)[^\n]*/)?.[0] ?? '',
    girar: async (o) => { sh('settings', 'put', 'system', 'accelerometer_rotation', '0'); sh('settings', 'put', 'system', 'user_rotation', o === 'LANDSCAPE' ? '1' : '0'); await espera(2000); },
    cerrar: async () => {},
  };
  return d;
}

export async function motor(nombre, salida) {
  mkdirSync(salida, { recursive: true });
  if (nombre === 'webkitgtk') return webdriver(nombre, 'WebKitWebDriver', ['--port=4555'], 4555, { 'webkitgtk:browserOptions': { binary: process.env.MINIBROWSER ?? '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation'] } }, salida);
  if (nombre === 'safari') return webdriver(nombre, 'safaridriver', ['-p', '4555'], 4555, { browserName: 'safari' }, salida);
  if (nombre === 'iphone') return iphone(salida);
  if (nombre === 'android') return android(salida);
  throw new Error(`no conozco el dispositivo «${nombre}»`);
}
