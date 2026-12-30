// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// SOLO PRUEBAS. FORJA en un dispositivo de verdad (o su simulador oficial): se usa como una persona, tocando la pantalla y escribiendo
// con su teclado, y se mira que todo responda, quepa y se guarde. Necesita las webs de preparar.mjs. Nunca usa la nube real.
//   node --import ./scripts/pruebas/registrar.mjs scripts/pruebas/dispositivos/comprobar.mjs <dispositivo> <webs> <salida> [partes]
//   dispositivo: iphone · android · safari · webkitgtk      partes: uso,conexion,beta1,cuenta,instalada (por defecto, las que tocan)
import { join, resolve } from 'node:path';

import { medallas } from '../../../src/calculos.ts';
import { datosDemo } from '../../../src/demo.ts';
import { VERSION } from '../../../src/version.ts';
import { instalarAndroid, instalarIphone } from './instalar.mjs';
import { espera, hasta, motor } from './motores.mjs';
import { servir } from './servidor.mjs';

const [cual, webs, salida, pedidas] = [process.argv[2], resolve(process.argv[3]), resolve(process.argv[4]), process.argv[5]];
const PARTES = (pedidas ?? (['iphone', 'android'].includes(cual) ? 'uso,conexion,beta1,cuenta,instalada' : 'uso,conexion,beta1,cuenta')).split(',');
// En el mensaje del commit: «[ios 27]» limita la pasada a ese iPhone y «[sin voz]» no toca el coach por voz.
const soloIos = process.env.MENSAJE?.match(/\[ios (\d+)\]/)?.[1];
if (soloIos && process.env.IOS && process.env.IOS !== soloIos) { console.log(`Omitido: la pasada es solo para iOS ${soloIos}.`); process.exit(0); }
const sinVoz = /\[sin voz\]/.test(process.env.MENSAJE ?? '');
const m = await motor(cual, salida);
const tactil = m.tactil;

let bien = 0, mal = 0;
let sinInternet = false;
let lienzoRoto = false; // el Mac virtual de GitHub no sabe ni leer un dibujo de 20×20: ahí no se puede juzgar a la app
const noComprobado = [];
const prueba = (nombre, cond, detalle = '') => {
  if (cond) { bien++; console.log('  ✓', nombre); } else { mal++; console.log('  ✗', nombre, detalle === '' ? '' : `\n      ${typeof detalle === 'string' ? detalle : JSON.stringify(detalle).slice(0, 900)}`); }
  return !!cond;
};
const nota = (...x) => console.log('    ·', ...x.map((y) => (typeof y === 'string' ? y : JSON.stringify(y))));
const sinComprobar = (que, porque) => { noComprobado.push(`${que}: ${porque}`); console.log('  –', que, `(sin comprobar: ${porque})`); };
const t = JSON.stringify;
let nfoto = 0;
const foto = (nombre) => m.foto(`${String(++nfoto).padStart(2, '0')}-${nombre}`).catch((e) => nota('sin foto:', e.message));

// ---------- Una página de FORJA abierta en el dispositivo ----------
function pagina(s) {
  const p = {
    s,
    js: (x, max) => s.js(x, max),
    texto: () => s.js('document.body.innerText'),
    ve: async (patron, max = 8000) => !!(await hasta(async () => patron.test(await p.texto()), max)),
    datos: async () => JSON.parse((await s.js(`localStorage.getItem('mi-gym:v1')`)) ?? 'null'),
    url: `http://localhost:${s.puerto}/`,
    abrir: () => s.nueva(() => m.abrir(p.url)),
    // Deja puestos los datos de la demo antes de que arranque la app (con ella abierta, los pisaría al guardar los suyos).
    sembrar: async () => {
      await s.nueva(() => m.abrir(`${p.url}__sonda/calibrar.html`));
      await s.js(`(() => { localStorage.setItem('mi-gym:v1', ${t(JSON.stringify(demo()))}); localStorage.setItem('mi-gym:beta-v1', '{"v":1,"conDatos":true,"visto":true}'); })()`);
    },
    recargar: (antes = '0') => s.nueva(() => s.js(`setTimeout(() => { ${antes}; location.reload(); }, 60)`)),
    // Mide dónde cae un toque dentro de la página: el navegador tiene barras encima.
    calibrar: async () => {
      if (!tactil) return;
      // El primer arranque del navegador en un dispositivo recién creado puede tardar minutos.
      for (let i = 0; ; i++) try { await s.nueva(() => m.abrir(`${p.url}__sonda/calibrar.html`), 60000); break; } catch (e) { await foto('el-navegador-no-abre'); if (i === 3) throw e; }
      await espera(1500);
      await p.medirOrigen();
    },
    medirOrigen: async (alto = 0.45) => {
      const z = await m.tamano();
      const px = [z.width / 2, z.height * alto];
      const dpr = cual === 'android' ? await s.js('devicePixelRatio') : 1;
      const q = await hasta(async () => { await s.js('__sonda.toque = null'); await m.tocarPantalla(...px); return hasta(() => s.js('__sonda.toque'), 2500); }, 15000);
      if (!q) throw new Error('la página no recibe los toques');
      m.origen({ x: px[0] - q.x * dpr, y: px[1] - q.y * dpr }, dpr);
      nota('la página empieza en', m.origen(), 'pantalla', z);
    },
    // `max`: cuánto esperar a que aparezca. `recarga`: el toque abre la página de nuevo.
    tocar: async (codigo, nombre, { max = 8000, recarga = false } = {}) => {
      const donde = await hasta(() => s.js(`__sonda.apuntarA(${codigo})`), max);
      if (!donde) throw new Error(`no encuentro «${nombre}»`);
      if (donde.tapado) nota(`«${nombre}» está tapado por «${donde.tapado}»`);
      if (recarga) return s.nueva(() => m.tocar(donde.x, donde.y));
      let sitio = donde;
      const ajuste = { x: 0, y: 0 }; // con el teclado abierto, iOS desplaza lo que se ve sin decirlo del todo: se corrige con dónde cayó el dedo
      for (let i = 0; i < 4; i++) {
        await m.tocar(sitio.x + ajuste.x, sitio.y + ajuste.y);
        const q = await hasta(() => s.js('__sonda.toque'), 2500, 100);
        if (q?.bien) {
          // Una persona que ve que no pasa nada vuelve a tocar. Se apunta, por si se repite y es cosa de la app.
          const fin = await hasta(() => s.js('__sonda.toque?.fin'), 1500, 100).catch(() => 'click');
          if (fin === 'click' || !tactil) break;
          nota(`toque ${i + 1} en «${nombre}»: el dedo llegó, pero el navegador no lo dio por clic (${fin ?? 'sin respuesta'})`);
          continue;
        }
        if (q && tactil) { ajuste.x += sitio.cx - q.x; ajuste.y += sitio.cy - q.y; }
        nota(`toque ${i + 1} en «${nombre}»: ${q ? `cayó en «${q.que}» (${Math.round(q.x)},${Math.round(q.y)} en vez de ${Math.round(sitio.cx)},${Math.round(sitio.cy)}; desplazado ${Math.round(sitio.cy - sitio.y)})` : 'no llegó'}`);
        sitio = (await s.js(`__sonda.apuntarA(${codigo})`)) ?? sitio;
      }
      await espera(450);
    },
    clic: (texto, i = 0, aria = false, o = {}) => p.tocar(`__sonda.buscar(${t(texto)}, ${i}, ${aria})`, texto, o),
    aria: (texto, i = 0, o = {}) => p.clic(texto, i, true, o),
    hay: (texto, aria = false) => s.js(`!!__sonda.buscar(${t(texto)}, 0, ${aria})`),
    // Toca el campo, espera al teclado, comprueba que no lo tapa ni amplía la página, y escribe.
    escribir: async (etiqueta, valor, { comprobar = '', i = 0 } = {}) => {
      // El alto de antes de que salga el teclado (si ya estaba, el de la primera vez).
      const alto = await s.js(`/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && __sonda.sinTeclado || (__sonda.sinTeclado = innerHeight)`);
      await p.aria(etiqueta, i);
      // Chrome ofrece la contraseña guardada encima de la página: «atrás» la quita y se vuelve a tocar el campo.
      if (cual === 'android' && /Email|Contraseña/.test(etiqueta) && (await m.nativo(/¿Usar contraseña guardada\?|Use saved password\?/, 1500))) { await m.tecla(4); await espera(1000); await p.aria(etiqueta, i); }
      if (tactil) {
        const abierto = await hasta(async () => { const f = await s.js('__sonda.foco()'); return f.visto < alto - 100 || f.innerHeight < alto - 100 ? f : null; }, 15000);
        await espera(500);
        const f = await s.js('__sonda.foco()');
        if (comprobar) {
          prueba(`${comprobar}: al tocar «${etiqueta}» sale el teclado y no hay zoom`, abierto && f.campo === etiqueta && Math.abs(f.escala - 1) < 0.01, f);
          prueba(`${comprobar}: con el teclado, el campo «${etiqueta}» se ve entero`, f.arriba >= 0 && f.abajo <= f.visto + 1 && f.seVe > 0.97, f);
          await foto(`teclado-${comprobar.toLowerCase().replaceAll(' ', '-')}`);
        }
      }
      await s.js('document.activeElement.select && document.activeElement.select()');
      await m.teclear(valor);
      const quedo = await hasta(async () => (await s.js('document.activeElement.value')) === valor, 3000);
      if (!quedo) await foto(`no-llega-${etiqueta.toLowerCase().replace(/[^a-z]+/g, '-')}`);
      if (comprobar || !quedo) prueba(`${comprobar || 'campo'}: lo escrito en «${etiqueta}» llega entero`, quedo, await s.js('document.activeElement.value'));
    },
    cerrarTeclado: async (comprobar = '') => {
      await s.js('document.activeElement.blur()');
      if (!tactil) return;
      const vuelve = await hasta(async () => { const f = await s.js('__sonda.foco()'); return Math.abs(f.visto - f.innerHeight) < 2 && f.desplazado.every((x) => x === 0) ? f : null; }, 4000);
      if (comprobar) prueba(`${comprobar}: al cerrar el teclado la pantalla vuelve a su sitio`, vuelve, await s.js('__sonda.foco()'));
      await espera(300);
    },
    // Las comprobaciones de tamaño de lo que haya ahora en pantalla.
    medir: async (nombre, { conFoto = true } = {}) => {
      const x = await s.js('__sonda.medir()');
      // iOS a veces sigue diciendo que está donde se le pidió aunque no se haya movido: manda lo que pasa al arrastrar con el dedo.
      if (x.seMueveDeLado && x.anchoDocumento <= x.ancho && m.arrastrar) {
        const y = x.alto / 2 + 60;
        await m.arrastrar(x.ancho * 0.7, y, x.ancho * 0.3, y, 0.3);
        await espera(1200);
        const tras = await s.js('Math.round(scrollX)');
        nota(`${nombre}: decía estar movida ${x.seMueveDeLado} px a un lado; al arrastrar con el dedo, ${tras}`);
        x.seMueveDeLado = tras;
      }
      prueba(`${nombre}: nada se sale por los lados ni se desplaza en horizontal`, x.anchoDocumento <= x.ancho + 1 && !x.seMueveDeLado && !x.fuera.length, { ancho: x.ancho, documento: x.anchoDocumento, deLado: x.seMueveDeLado, fuera: x.fuera.slice(0, 6) });
      prueba(`${nombre}: campos de 16 px o más`, !x.campos.length, x.campos);
      prueba(`${nombre}: botones de 44 px o más (${x.cuantos})`, !x.pequenos.length, x.pequenos.slice(0, 12));
      prueba(`${nombre}: nada que tocar bajo la hora, la muesca o la barra de inicio`, !x.bajoBarra.length, { zonas: x.zonas, cuales: x.bajoBarra.slice(0, 8) });
      if (conFoto) await foto(nombre.toLowerCase().replace(/[^a-záéíóúñ0-9]+/g, '-'));
      return x;
    },
    sinErrores: (que) => {
      for (const [tipo, texto] of [['error', 'errores de JavaScript'], ['csp', 'bloqueos de la política de contenido'], ['consola', 'errores en la consola'], ['recurso', 'archivos sin cargar']]) {
        const l = s.de(tipo).slice(vistos[tipo] ?? 0);
        if (tipo === 'recurso' && sinInternet) continue; // el lector de tickets se descarga de fuera
        prueba(`${que}: sin ${texto}`, !l.length, [...new Set(l)].slice(0, 4));
        vistos[tipo] = s.de(tipo).length;
      }
    },
  };
  const vistos = {};
  return p;
}

// Con sus medallas ya vistas: si no, su aviso tapa unos segundos lo que se quiere tocar.
const demo = () => { const d = datosDemo(); return { ...d, medallasVistas: medallas(d).filter((x) => x.hecho).map((x) => x.id) }; };
const PESTANAS = ['Coach', 'Rutinas', 'Comida', 'Arena', 'Progreso'];
const pestana = async (p, nombre) => {
  const cual = `[...document.querySelectorAll('[role=tab]')].filter((e) => e.textContent.trim() === ${t(nombre)}).at(-1)`;
  for (let i = 0; i < 3; i++) { await p.tocar(cual, `pestaña ${nombre}`); await espera(500); if (await p.js(`${cual}?.getAttribute('aria-selected') === 'true'`)) return; nota(`la pestaña ${nombre} no ha cambiado con el toque`); }
};

// ---------- Primer uso y uso diario, sin cuenta ----------
async function uso(p, donde) {
  console.log(`\n${donde}: qué ofrece el navegador`);
  const nav = await p.js(`(async () => ({ ua: navigator.userAgent, seguro: isSecureContext, almacen: (() => { try { localStorage.setItem('_', '1'); localStorage.removeItem('_'); return true; } catch { return false; } })(), azar: !!crypto.getRandomValues && !!crypto.randomUUID && !!crypto.subtle, trabajador: 'serviceWorker' in navigator, caches: 'caches' in window, pantalla: 'wakeLock' in navigator, voz: 'speechSynthesis' in window, voces: 'speechSynthesis' in window ? speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang)).length : 0, compartir: !!navigator.share, archivoJson: !!navigator.canShare?.({ files: [new File(['{}'], 'a.json', { type: 'application/json' })] }), archivoPng: !!navigator.canShare?.({ files: [new File(['x'], 'a.png', { type: 'image/png' })] }), portapapeles: !!navigator.clipboard?.writeText, sonido: !!(window.AudioContext || window.webkitAudioContext), persistente: await navigator.storage?.persisted?.(), modo: matchMedia('(display-mode: standalone)').matches ? 'instalada' : 'navegador', vibrar: 'vibrate' in navigator }))()`);
  nota(nav);
  prueba('contexto seguro, almacenamiento, azar criptográfico, service worker y caché', nav.seguro && nav.almacen && nav.azar && nav.trabajador && nav.caches, nav);
  // Lo mínimo que hace falta para reducir una captura o leer un ticket, sin nada de FORJA por medio.
  const lienzo = await p.js(`(async () => { try {
    const c = document.createElement('canvas'); c.width = c.height = 20; const x = c.getContext('2d'); x.fillStyle = '#c00'; x.fillRect(0, 0, 20, 20);
    const r = { punto: [...x.getImageData(5, 5, 1, 1).data] };
    for (const f of ['png', 'jpeg', 'webp']) { r[f] = await new Promise((ok) => c.toBlob((b) => ok(b ? b.type + ' ' + b.size : null), 'image/' + f)); r['url-' + f] = c.toDataURL('image/' + f).slice(0, 26); }
    try { const o = new OffscreenCanvas(20, 20); o.getContext('2d').fillRect(0, 0, 9, 9); const b = await o.convertToBlob(); r.fuera = b.type + ' ' + b.size; } catch (e) { r.fuera = String(e); }
    return r;
  } catch (e) { return { roto: String(e) }; } })()`);
  nota('lienzo:', lienzo);
  lienzoRoto = !lienzo.png || !lienzo.jpeg;
  prueba('sonido, voz y portapapeles', nav.sonido && (nav.voz || cual === 'webkitgtk') && nav.portapapeles, nav); // WebKitGTK no trae voz

  console.log(`\n${donde}: primer uso`);
  prueba('abre y pide crear el plan', await p.ve(/Crea tu plan/, 60000), (await p.texto()).slice(0, 200));
  if (await p.hay('Entendido')) { await p.medir('Bienvenida'); await p.clic('Entendido'); }
  const portada = await p.medir('Crear plan');
  nota('ventana', [portada.ancho, portada.alto], 'pantalla', portada.pantalla, `×${portada.dpr}`, 'zonas seguras', portada.zonas);
  if (await p.hay('Cómo instalarla')) {
    await p.clic('Cómo instalarla');
    await p.medir('Instrucciones de instalación');
    await p.clic('Entendido');
  }
  await p.escribir('Edad', '30', { comprobar: 'Crear plan' });
  await p.escribir('Altura (cm)', '178');
  await p.escribir('Peso (kg)', '80', { comprobar: 'Crear plan, último campo' });
  await p.cerrarTeclado('Crear plan');
  await p.clic('Crear mi plan', 0);
  await p.ve(/¿Con qué dificultad/);
  await p.medir('Elegir dificultad');
  await p.clic('Crear mi plan', -1);
  prueba('se crea el plan y aparece Coach', await p.ve(/Tu coach/) && (await p.datos()).rutinas.length > 0);
  for (const x of PESTANAS) { await pestana(p, x); await p.medir(x); }
  if (tactil) {
    // Con el dedo: ni la página ni lo que se ve deben irse hacia un lado.
    const z = await m.tamano();
    await m.arrastrar(z.width * 0.7, z.height * 0.5, z.width * 0.3, z.height * 0.5, 0.2);
    await espera(700);
    const q = await p.js('[scrollX, visualViewport.offsetLeft, visualViewport.scale]');
    prueba('al deslizar de lado con el dedo la pantalla no se mueve', Math.round(q[0]) === 0 && Math.round(q[1]) === 0 && Math.abs(q[2] - 1) < 0.01, q);
  }

  console.log(`\n${donde}: un entreno`);
  await pestana(p, 'Coach');
  await p.clic('Empezar', 0);
  if (await p.ve(/¿Cómo estás hoy\?/, 3000)) { await p.medir('Cómo estás hoy'); await p.clic('Empezar', -1); }
  prueba('el entreno empieza', await p.ve(/0 de \d+ series/));
  if (nav.voz && !sinVoz) await p.aria('Coach por voz');
  await p.aria('Serie 1 hecha');
  prueba('al marcar una serie empieza el descanso', await p.ve(/Descanso\n/, 4000) && (await p.datos()).activo.ejercicios[0].series[0].hecha);
  const a = await p.js(`document.querySelector('[role=timer]').textContent`);
  await espera(2500);
  const b = await p.js(`document.querySelector('[role=timer]').textContent`);
  prueba('el temporizador baja', a !== b, [a, b]);
  await p.medir('Entreno con descanso');
  if (nav.pantalla) {
    const pedido = await hasta(() => p.s.de('pantalla').find((x) => x.bien), 3000);
    prueba('la pantalla se queda encendida durante el entreno (Wake Lock)', pedido, p.s.de('pantalla'));
  } else sinComprobar('pantalla encendida', 'este navegador no tiene Wake Lock');
  const nombre = await p.js(`document.querySelector('[id^=ejercicio-]').textContent`);
  await p.escribir(`${nombre}, serie 2, kilos`, '42', { comprobar: 'Entreno' });
  await p.escribir(`${nombre}, serie 2, repeticiones`, '9');
  await p.cerrarTeclado('Entreno');
  // Un ejercicio de más abajo, con la barra del descanso puesta: el caso en el que más fácil es que el teclado lo tape.
  const ultimo = await p.js(`[...document.querySelectorAll('[id^=ejercicio-]')].at(-1).textContent`);
  await p.escribir(`${ultimo}, serie 1, kilos`, '20', { comprobar: 'Entreno, último ejercicio' });
  await p.cerrarTeclado();
  await terminarDescanso(p, 'con la app delante');
  if (cual === 'iphone' || cual === 'android') {
    await p.aria('Serie 2 hecha');
    await p.ve(/Descanso\n/, 4000);
    await m.inicio();
    await espera(6000);
    await m.volver();
    await espera(1500);
    prueba('al volver de otra app, el entreno y el descanso siguen', await p.ve(/Descanso\n/, 6000) || await p.ve(/2 de \d+ series/, 2000));
    if (nav.pantalla) { const n = p.s.de('pantalla').filter((x) => x.bien).length; prueba('y se vuelve a pedir que no se apague la pantalla', n >= 2, p.s.de('pantalla')); }
    if (await p.hay('Saltar')) await terminarDescanso(p, 'después de haber ido a otra app');
  }
  const antes = (await p.datos()).sesiones.length;
  await p.clic('Terminar', 0);
  await p.medir('Terminar entreno');
  await p.clic('Terminar y guardar');
  prueba('el entreno se guarda', await p.ve(/Entreno guardado/) && (await p.datos()).sesiones.length === antes + 1);
  await p.medir('Entreno guardado');
  await p.clic('Bien', -1);
  await p.clic('Listo');
  const ses = (await p.datos()).sesiones[0];
  prueba('con lo que se escribió (42 kg × 9)', !tactil || ses.ejercicios[0].series.some((x) => x.peso === 42 && x.reps === 9), ses.ejercicios[0]);

  console.log(`\n${donde}: comida y agua`);
  await pestana(p, 'Comida');
  await p.escribir('Nombre del alimento', 'Tortilla', { comprobar: 'Comida' });
  await p.escribir('Gramos de proteína', '20');
  await p.escribir('Calorías', '300', { comprobar: 'Comida, último campo' });
  await p.cerrarTeclado('Comida');
  await p.clic('Añadir', 0);
  await p.clic('+ 250 ml');
  const d = await p.datos();
  prueba('se apuntan la comida y el agua', JSON.stringify(d.comida).includes('Tortilla') && Object.values(d.agua)[0] === 250, { comida: d.comida, agua: d.agua });
  for (const x of ['Despensa', 'Recetas', 'Menú']) { await p.clic(x, 0); await espera(600); await p.medir(`Comida ${x}`); }
  // Un diálogo con campos: con el teclado abierto tiene que verse el campo que se escribe y poder terminar.
  await p.clic('Despensa', 0);
  await p.escribir('Alimento', 'Kimchi');
  await p.escribir('Cantidad', '200');
  await p.cerrarTeclado();
  await p.clic('Añadir', 0);
  if (prueba('un producto desconocido abre su diálogo', await p.ve(/Crear "Kimchi"/, 5000))) {
    await p.escribir('Proteína del alimento', '2');
    await p.escribir('Grasa del alimento', '1', { comprobar: 'Diálogo con campos' });
    await p.clic('Guardar alimento');
    prueba('y se guarda sin cerrar antes el teclado', await hasta(async () => (await p.datos()).despensa.some((x) => x.cantidad === 200), 5000) && !/Crear "Kimchi"/.test(await p.texto()), (await p.datos()).despensa);
    await p.js('document.activeElement.blur()');
    await espera(800);
  }

  console.log(`\n${donde}: Ajustes y tema claro`);
  await pestana(p, 'Coach');
  await p.aria('Ajustes y apariencia');
  await espera(700);
  await p.medir('Ajustes');
  prueba(`Ajustes enseña la versión ${VERSION}`, (await p.texto()).includes(`Versión ${VERSION}`));
  await p.clic('💬 Ayuda y opiniones');
  await espera(600);
  await p.medir('Ayuda y opiniones');
  await p.escribir('Tu mensaje', 'Prueba', { comprobar: 'Ayuda y opiniones' });
  await p.cerrarTeclado('Ayuda y opiniones');
  await p.aria('Cerrar ayuda y opiniones');
  await espera(500);
  await p.clic('☀️ Claro');
  await p.clic('Aplicar cambios', 0, false, { recarga: true });
  await p.ve(/Tu coach/, 20000);
  const claro = await p.js(`({ fondo: getComputedStyle(document.body).backgroundColor, barra: document.querySelector('meta[name=theme-color]').content })`);
  prueba('el tema claro se aplica al fondo y a la barra del navegador', claro.fondo === 'rgb(243, 244, 246)' && claro.barra === '#F3F4F6', claro);
  for (const x of ['Coach', 'Comida', 'Progreso']) { await pestana(p, x); await p.medir(`${x} en claro`); }
  await pestana(p, 'Coach');
  await p.aria('Ajustes y apariencia');
  await espera(600);
  await p.clic('🌙 Oscuro');
  await p.clic('Aplicar cambios', 0, false, { recarga: true });
  prueba('y vuelve al oscuro', await p.ve(/Tu coach/, 20000) && (await p.js('getComputedStyle(document.body).backgroundColor')) === 'rgb(0, 0, 0)');

  await copias(p, donde);
  await academia(p, donde);
  p.sinErrores(donde);
}

// Acorta el descanso hasta unos segundos y espera a que acabe: tiene que sonar y hablar.
async function terminarDescanso(p, cuando) {
  const sonidos = p.s.de('sonido').length, voces = p.s.de('voz').length;
  for (let i = 0; i < 20; i++) {
    const x = await p.js(`document.querySelector('[role=timer]')?.textContent ?? ''`);
    if (!x) break;
    const [min, seg] = x.split(':').map(Number);
    if (min * 60 + seg <= 20) break;
    await p.aria('Quitar 15 segundos');
  }
  const acabado = await p.ve(/¡A por la siguiente serie!/, 30000);
  prueba(`el descanso acaba y lo dice (${cuando})`, acabado);
  await espera(2500);
  const l = p.s.de('sonido').slice(sonidos), f = p.s.de('sonido-fin');
  prueba(`suena al acabar el descanso (${cuando})`, l.length === 3 && l.every((x) => x.estado === 'running') && f.length && f.at(-1).reloj > l[0].reloj, { empieza: l, acaba: f.slice(-1) });
  if (sinVoz) return sinComprobar(`voz al acabar el descanso (${cuando})`, 'pasada sin voz');
  if (!(await p.js(`'speechSynthesis' in window`))) return;
  const v = p.s.de('voz').slice(voces);
  if (v.some((x) => x.que === 'start')) prueba(`y el coach lo dice en voz alta (${cuando})`, v.some((x) => x.que === 'start' && /Fin del descanso/.test(x.texto)), v);
  else sinComprobar(`voz al acabar el descanso (${cuando})`, `el dispositivo de pruebas no llega a hablar: ${JSON.stringify(v.map((x) => x.error ?? x.que))}`);
}

// ---------- Copia de seguridad ----------
async function copias(p, donde) {
  console.log(`\n${donde}: copia de seguridad`);
  await pestana(p, 'Coach');
  const n = [p.s.de('compartir').length, p.s.de('descarga').length];
  await p.clic('Guardar copia');
  await espera(2500);
  await foto('guardar-copia');
  if (cual === 'iphone') {
    const hoja = await m.nativo(`type == 'XCUIElementTypeOther' AND name == 'ActivityListView' OR label CONTAINS 'forja-20'`, 9000);
    prueba('«Guardar copia» abre el menú de compartir de iOS con el archivo', hoja);
    const archivos = await m.nativo(`label IN {'Guardar en Archivos', 'Save to Files'}`, 3000);
    prueba('que ofrece «Guardar en Archivos»', archivos);
    await cerrarHoja();
    const r = await hasta(() => p.s.de('compartir')[n[0]], 6000);
    prueba('al cancelarlo no pasa nada raro (ni se descarga aparte)', r?.error?.startsWith('AbortError') && p.s.de('descarga').length === n[1], [r, p.s.de('descarga')]);
  } else {
    const c = p.s.de('compartir')[n[0]], d = p.s.de('descarga')[n[1]];
    nota('compartir:', c ?? 'no', 'descarga:', d ?? 'no');
    // Chrome enseña «Archivo descargado» encima de la parte de arriba de la página: se espera a que lo quite.
    if (cual === 'android' && d) await hasta(async () => !(await m.nativo(/^(Archivo descargado|File downloaded)$/, 800)), 40000, 1500);
    if (cual === 'android') { const hoja = await m.nativo(/forja-20.*json|Compartir|Compartiendo|Sharing/i, 4000); nota('en pantalla:', hoja?.texto ?? 'nada del sistema'); if (!d) { await m.tecla(4); await espera(800); } }
    prueba('«Guardar copia» entrega el archivo (compartir o descargar)', c || d, { c, d });
  }
  // Restaurar: primero el selector de verdad, luego la copia.
  const actual = await p.datos();
  if (cual === 'iphone') {
    await p.clic('Restaurar copia');
    const menu = await m.nativo(`label IN {'Seleccionar archivo', 'Seleccionar archivos', 'Choose File', 'Choose Files', 'Elegir archivo', 'Elegir archivos'}`, 8000);
    await foto('selector-de-archivos');
    prueba('«Restaurar copia» abre el selector de iOS', menu);
    await cerrarHoja();
  } else if (cual === 'android') {
    await p.clic('Restaurar copia');
    await espera(2500);
    await foto('selector-de-archivos');
    const quien = await m.enPrimerPlano();
    prueba('«Restaurar copia» abre el selector de Android', !/ChromeTabbedActivity|com\.google\.android\.apps\.chrome\.Main/.test(quien) || await m.nativo(/Archivos|Files|Recientes|Recent|Descargas|Cámara|Camera/i, 3000), quien);
    // El permiso de la cámara y luego el explorador de archivos: «atrás» hasta volver a la página.
    for (let i = 0; i < 4 && (i === 0 || !/ChromeTabbedActivity|chrome\.Main/.test(await m.enPrimerPlano())); i++) { await m.tecla(4); await espera(1200); }
  }
  await p.js('__sonda.sinSelector = true');
  await p.clic('Restaurar copia');
  const copia = { ...actual, sesiones: datosDemo().sesiones.slice(0, 5) };
  await p.js(`__sonda.entregar(new File([${t(JSON.stringify(copia))}], 'forja-copia.json', { type: 'application/json' }))`);
  prueba('una copia elegida se lee y pregunta antes de sustituir', await p.ve(/¿Restaurar esta copia\?/) && /5 entrenos/.test(await p.texto()));
  await p.clic('Restaurar');
  await espera(800);
  prueba('y se restaura', (await p.datos()).sesiones.length === 5, (await p.datos()).sesiones.length);
  await p.clic('Restaurar copia');
  await p.js(`__sonda.entregar(new File(['hola'], 'x.txt', { type: 'text/plain' }))`);
  prueba('un archivo que no es una copia se rechaza con un mensaje', await p.ve(/Ese archivo no es una copia de Forja/));
  await p.js('__sonda.sinSelector = false');
}
async function cerrarHoja() {
  const x = await m.nativo(`label IN {'Cerrar', 'Close', 'Cancelar', 'Cancel'} AND type == 'XCUIElementTypeButton'`, 2500);
  if (x) await m.pulsar(x);
  else { const z = await m.tamano(); await m.tocarPantalla(z.width / 2, 70); }
  await espera(1200);
}

async function academia(p, donde) {
  console.log(`\n${donde}: ticket e ilustraciones`);
  await pestana(p, 'Comida');
  await p.clic('Despensa', 0);
  await p.js('__sonda.sinSelector = true');
  await p.clic('Hacer foto del ticket');
  // La foto de un ticket: el lector (Tesseract) se descarga de internet y se ejecuta en el dispositivo.
  nota('ticket entregado, bytes:', await p.js(`__sonda.entregarMuestra('ticket.png')`));
  const fin = await hasta(async () => { const x = await p.texto(); return /No pude leer el ticket|No reconocí ningún/.test(x) ? 'mal' : !/Preparando el lector|Leyendo el ticket/.test(x) ? 'bien' : null; }, 150000, 1000);
  const quedo = await p.texto();
  await foto('ticket');
  if (lienzoRoto) sinComprobar('leer un ticket', 'este navegador no puede leer ni un dibujo mínimo');
  else if (/No pude leer el ticket/.test(quedo) && !(await p.js(`fetch('https://cdn.jsdelivr.net/npm/@tesseract.js-data/spa/package.json').then((r) => r.ok, () => false)`))) { sinInternet = true; sinComprobar('leer un ticket', 'aquí no hay salida a internet'); }
  else {
    const bien = prueba('se lee la foto de un ticket (Tesseract, dentro del dispositivo)', fin === 'bien' && /pollo/i.test(quedo) && /arroz/i.test(quedo), quedo.slice(0, 500));
    // La app no enseña el motivo técnico: se repite aquí la carga del lector para saber en qué paso falla.
    if (!bien) nota('el lector dice:', await p.js(`(async () => { const pasos = []; try { if (!window.Tesseract) return 'no se ha cargado tesseract.min.js'; const w = await Promise.race([Tesseract.createWorker('spa', 1, { logger: (m) => { if (pasos.at(-1) !== m.status) pasos.push(m.status); }, errorHandler: (e) => pasos.push('error: ' + (e?.message ?? e)) }), new Promise((_, mal) => setTimeout(() => mal(new Error('40 s sin terminar')), 40000))]); await w.terminate(); return ['carga bien', ...pasos]; } catch (e) { return [...pasos, String(e?.message ?? e)]; } })()`));
  }
  await p.js('__sonda.sinSelector = false');
}

// ---------- Sin conexión y versión nueva ----------
async function conexion(p, donde, { siguiente, marca }) {
  const { s } = p;
  console.log(`\n${donde}: sin conexión`);
  const t0 = Date.now();
  const listo = await hasta(() => p.js(`navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === 'activated')`), 120000);
  prueba('el service worker se instala y se activa', listo, await p.js(`navigator.serviceWorker.getRegistration().then((r) => r ? [r.installing?.state, r.waiting?.state, r.active?.state] : 'sin registrar')`));
  nota('segundos esperando al service worker:', Math.round((Date.now() - t0) / 1000));
  const cache = await p.js(`(async () => { const k = (await caches.keys()).filter((x) => x.startsWith('forja-')); const n = k.length ? (await (await caches.open(k[0])).keys()).length : 0; const sw = await (await fetch('sw.js', { cache: 'no-store' })).text(); return { k, n, esperados: JSON.parse(sw.match(/ARCHIVOS = (\\[.*\\]);/)[1]).length, hoy: sw.match(/CACHE = "([^"]+)"/)[1] }; })()`);
  prueba('y guarda todos los archivos de la app', cache.k.length === 1 && cache.k[0] === cache.hoy && cache.n === cache.esperados, cache);
  const antes = await p.datos();
  s.cortar();
  await p.recargar();
  prueba('sin servidor, la app abre con tus datos', await p.ve(/Tu coach/, 20000) && (await p.datos()).sesiones.length === antes.sesiones.length, { texto: (await p.texto()).slice(0, 300), sesiones: (await p.datos())?.sesiones?.length, antes: antes.sesiones.length });
  for (const x of PESTANAS) { await pestana(p, x); if (!(await p.texto()).trim()) prueba(`sin conexión: ${x} se ve`, false); }
  await pestana(p, 'Comida');
  if (await p.hay('Hoy')) await p.clic('Hoy', 0);
  const agua = Object.values((await p.datos()).agua).at(-1) ?? 0;
  await p.clic('+ 500 ml');
  await foto('sin-conexion');
  prueba('sin conexión, las cinco pestañas funcionan y se puede apuntar', Object.values((await p.datos()).agua).at(-1) === agua + 500);
  const dibujos = await p.js(`Promise.all(['press-de-banca-1', 'dominadas-1'].map((f) => fetch('academia/' + f + '.webp').then((r) => r.blob()).then((b) => createImageBitmap(b)).then((x) => x.width > 0, () => false)))`);
  prueba('sin conexión, los dibujos de Academy se ven', dibujos.every(Boolean), dibujos);
  await p.recargar();
  prueba('lo apuntado sin conexión sigue al recargar', await p.ve(/Tu coach/, 20000) && Object.values((await p.datos()).agua).at(-1) === agua + 500);
  if (tactil) await apagadoDelTodo(p, donde);

  console.log(`\n${donde}: versión nueva`);
  const guardado = await p.datos();
  s.poner(join(webs, siguiente));
  s.cortar(false);
  await p.recargar();
  await p.ve(/Tu coach/, 20000);
  await dejarQueSeActualice(p);
  prueba('al volver la red, una recarga trae la versión nueva', await p.js(marca), await p.js(`[...document.scripts].map((x) => x.src).join(' ')`));
  const cambiada = await hasta(() => p.js(`(async () => { const sw = await (await fetch('sw.js', { cache: 'no-store' })).text(); const k = (await caches.keys()).filter((x) => x.startsWith('forja-')); return k.length === 1 && k[0] === sw.match(/CACHE = "([^"]+)"/)[1]; })()`), 40000);
  prueba('el service worker nuevo sustituye al anterior y limpia su caché', cambiada, await p.js('caches.keys()'));
  prueba('sin perder ni cambiar ningún dato', JSON.stringify(await p.datos()) === JSON.stringify(guardado));
  s.cortar();
  await p.recargar();
  prueba('y la versión nueva también abre sin conexión', await p.ve(/Tu coach/, 20000) && await p.js(marca));
  s.cortar(false);
  // Sin red es normal que falle pedir version.json; lo que no puede haber son errores de la app.
  p.sinErrores(`${donde}, sin conexión`);
}

// Chrome busca el service worker nuevo cuando la página deja de pedir cosas: la sonda se calla un rato, como en el uso normal.
async function dejarQueSeActualice(p) { await p.js('__sonda.callar(15000)'); await espera(16000); }

// Servidor parado de verdad y navegador cerrado: se abre de cero, como en el gimnasio sin cobertura.
async function apagadoDelTodo(p, donde) {
  const { s } = p;
  await s.apagar();
  await m.cerrarApp();
  await espera(1500);
  await m.reabrir(p.url);
  const ve = await m.nativo(cual === 'iphone' ? `label CONTAINS 'Tu coach' OR label == 'Progreso'` : /^(Tu coach|Progreso)$/, 25000);
  await espera(1000);
  await foto(`${donde.toLowerCase()}-cerrada-y-sin-red`);
  prueba('cerrada del todo y con el servidor apagado, vuelve a abrir con sus pantallas', ve);
  await s.encender();
  prueba('y se reconecta', await hasta(() => p.js('1').catch(() => null), 40000));
}

// ---------- De la beta.1 publicada a la beta.2 ----------
async function beta1(p, donde, { yaAbierta = false } = {}) {
  const { s } = p;
  console.log(`\n${donde}: de la beta.1 a la beta.2`);
  if (!yaAbierta) await p.abrir();
  await p.ve(/Crea tu plan|Tu coach/, 60000);
  prueba('se parte de la beta.1 de verdad', (await p.js(`fetch('version.json').then((r) => r.json()).then((x) => x.version)`)) === '1.0.0-beta.1');
  // Datos de la demo: se ponen y se recarga al momento, para que la app no llegue a guardar los suyos encima.
  await p.recargar(`localStorage.setItem('mi-gym:v1', ${t(JSON.stringify(demo()))}); localStorage.setItem('mi-gym:beta-v1', '{"v":1,"conDatos":true,"visto":true}')`);
  prueba('con meses de entrenos y comidas guardados', await p.ve(/Tu coach/, 30000) && (await p.datos()).sesiones.length > 5);
  await hasta(() => p.js(`navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === 'activated')`), 30000);
  await espera(1000);
  const antes = await p.datos();
  await foto('beta1');
  s.poner(join(webs, 'beta2'));
  if (cual === 'iphone' || cual === 'android') {
    await m.inicio();
    await espera(1500);
    await m.volver();
    const avisa = await p.ve(/Hay una versión nueva/, 15000);
    prueba('al volver a la app, la beta.1 avisa de que hay versión nueva', avisa);
    await foto('beta1-aviso');
    if (avisa) await p.clic('Actualizar', 0, false, { recarga: true }); else await p.recargar();
  } else await p.recargar();
  await p.ve(/Tu coach/, 30000);
  const despues = await p.datos();
  const igual = (k) => JSON.stringify(antes[k]) === JSON.stringify(despues[k]);
  const claves = Object.keys(antes).filter((k) => k !== 'ajustes' && k !== 'medallasVistas');
  prueba('los datos quedan idénticos', claves.every(igual), claves.filter((k) => !igual(k)));
  await foto('beta2-tras-actualizar');
  await p.aria('Ajustes y apariencia');
  prueba(`ya es la ${VERSION}`, await p.ve(new RegExp(`Versión ${VERSION.replaceAll('.', '\\.')}`)));
  await p.aria('Cerrar ajustes');
  await dejarQueSeActualice(p);
  const cambiado = await hasta(() => p.js(`(async () => { const sw = await (await fetch('sw.js', { cache: 'no-store' })).text(); const k = (await caches.keys()).filter((x) => x.startsWith('forja-')); return k.length === 1 && k[0] === sw.match(/CACHE = "([^"]+)"/)[1]; })()`), 40000);
  prueba('la copia sin conexión de la beta.1 se cambia por la de la beta.2', cambiado, await p.js('caches.keys()'));
  s.cortar();
  await p.recargar();
  prueba('y funciona sin conexión, con los datos', await p.ve(/Tu coach/, 20000) && (await p.datos()).sesiones.length === antes.sesiones.length);
  s.cortar(false);
  p.sinErrores('Actualización');
}

// ---------- Con cuenta (nube simulada) ----------
const API = 'http://127.0.0.1:54321';
const nube = async (ruta, cuerpo) => (await fetch(API + ruta, { method: cuerpo ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-prueba': 'si' }, ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}) })).json();
const sql = (q, params = []) => nube('/__prueba/sql', { sql: q, params });
async function cuenta(p, donde) {
  console.log(`\n${donde}: con cuenta (nube simulada)`);
  const correo = `prueba-${Date.now()}@ejemplo.es`, clave = 'secreto-de-prueba-1';
  await p.abrir();
  prueba('ofrece entrar o crear cuenta', await p.ve(/Entrar/, 60000));
  if (await p.hay('Entendido')) await p.clic('Entendido');
  await p.medir('Entrar');
  await p.clic('Crear cuenta', -1);
  await p.medir('Crear cuenta');
  await p.escribir('Email', correo, { comprobar: 'Crear cuenta' });
  await p.escribir('Contraseña', clave, { comprobar: 'Crear cuenta, contraseña' });
  await p.cerrarTeclado();
  await p.aria('Tengo 16 años o más y acepto los términos de uso y la política de privacidad');
  await p.aria('Consiento que se guarden mis datos en la nube');
  await p.tocar(`[...document.querySelectorAll('[role=button]')].filter((e) => /^Crear (mi )?cuenta$/.test(e.textContent.trim())).at(-1)`, 'Crear cuenta');
  prueba('se crea la cuenta y entra', await p.ve(/Crea tu plan/, 20000), (await p.texto()).slice(0, 300));
  await espera(1500);
  if (tactil) await quitarAvisoContrasena();
  for (const x of ['Entendido']) if (await p.hay(x)) await p.clic(x);
  await p.js('document.activeElement.blur()');
  await p.escribir('Edad', '31'); await p.escribir('Altura (cm)', '170'); await p.escribir('Peso (kg)', '70');
  await p.cerrarTeclado();
  await p.clic('Crear mi plan', 0);
  await p.clic('Crear mi plan', -1);
  await p.ve(/Tu coach/);
  const id = (await sql('select user_id from public.datos_usuario'))?.at?.(-1)?.user_id ?? (await p.js(`localStorage.getItem('mi-gym:dueno')`));
  const enNube = async () => (await sql('select datos from public.datos_usuario where user_id = $1', [id]))[0]?.datos;
  prueba('el plan llega a la nube', await hasta(async () => (await enNube())?.perfil?.edad === 31, 15000));
  // Sin red hacia la nube: lo cortamos desde la página (la nube simulada no se toca).
  await opinion(p, id);
  await p.recargar();
  prueba('al volver a abrir sigue la sesión iniciada', await p.ve(/Tu coach/, 20000) && !(await p.hay('Crear cuenta')));
  await pestana(p, 'Arena');
  await espera(1500);
  await p.medir('Arena con cuenta');
  await pestana(p, 'Coach');
  await p.clic('Cerrar sesión');
  prueba('cerrar sesión guarda y sale', await p.ve(/¿Olvidaste la contraseña\?/, 20000) && !(await p.datos()).perfil);
  await p.escribir('Email', correo); await p.escribir('Contraseña', clave);
  await p.cerrarTeclado();
  await p.tocar(`[...document.querySelectorAll('[role=button]')].filter((e) => e.textContent.trim() === 'Entrar').at(-1)`, 'Entrar');
  prueba('y al entrar de nuevo vuelven los datos', await p.ve(/Tu coach/, 20000) && (await p.datos()).perfil.edad === 31);
  if (tactil) await quitarAvisoContrasena();
  p.sinErrores('Con cuenta');
}
async function quitarAvisoContrasena() {
  if (cual === 'iphone') { const x = await m.nativo(`label IN {'Ahora no', 'Not Now', 'Nunca para este sitio web'}`, 2500); if (x) { await foto('aviso-contrasena'); await m.pulsar(x); } } else { const x = await m.nativo(/^(Nunca|Never|No, gracias|No thanks|Ahora no|Not now)$/i, 2500); if (x) { await foto('aviso-contrasena'); await m.pulsar(x); } }
}

// Una opinión con captura. En el iPhone se elige una foto HEIC de verdad en la fototeca.
async function opinion(p, id) {
  await pestana(p, 'Coach');
  await p.aria('Ajustes y apariencia');
  await p.clic('💬 Ayuda y opiniones');
  await p.escribir('Tu mensaje', 'Prueba con foto');
  await p.cerrarTeclado();
  let elegida = null;
  if (cual === 'iphone' && process.env.CON_FOTO) {
    await p.clic('📎 Añadir una captura');
    await m.pulsarNativo(`label IN {'Fototeca', 'Photo Library'} AND type == 'XCUIElementTypeButton'`, 8000);
    await espera(4000);
    await foto('fototeca');
    const fotos = await m.nativos(`type == 'XCUIElementTypeImage' AND (label BEGINSWITH 'Foto' OR label BEGINSWITH 'Photo' OR identifier == 'PXGGridLayout-Info')`).catch(() => []);
    nota('fotos en la fototeca:', fotos.length);
    if (fotos.length) await m.pulsar(fotos.at(-1));
    else { const z = await m.tamano(); await m.tocarPantalla(z.width * 0.17, z.height * 0.58); await espera(1000); } // iOS 27 no nombra las fotos: se toca la rejilla
    const vale = await m.nativo(`label IN {'Añadir', 'Add', 'Listo', 'Done', 'OK', 'Aceptar', 'Seleccionar', 'Choose', 'Elegir'} AND type == 'XCUIElementTypeButton'`, 3000);
    if (vale) await m.pulsar(vale);
    elegida = await hasta(() => p.s.de('archivo').at(-1)?.[0], 15000);
    await foto('foto-elegida');
    if (!prueba('se puede elegir una foto de la fototeca del iPhone', elegida)) { await cerrarHoja(); await p.js('__sonda.sinSelector = true'); }
    else nota('la foto llega a la app como', elegida);
  }
  if (!elegida) {
    await p.js('__sonda.sinSelector = true');
    await p.clic('📎 Añadir una captura');
    nota('foto entregada, bytes:', await p.js(`__sonda.entregarMuestra('foto-girada.jpg')`));
  }
  const preparada = await hasta(() => p.js(`!!__sonda.buscar('Vista previa de la captura', 0, true)`), 20000);
  if (lienzoRoto && !preparada) sinComprobar('enviar una captura', 'este navegador no puede leer ni un dibujo mínimo');
  else prueba('la imagen se reduce y se ve antes de enviarla', preparada, (await p.texto()).match(/No se pudo preparar[^\n]*|Solo se admiten[^\n]*/)?.[0] ?? '');
  await p.js('__sonda.sinSelector = false');
  if (preparada && !elegida) prueba('y sale derecha aunque la cámara la guardara girada', await p.js(`(() => { const e = __sonda.buscar('Vista previa de la captura', 0, true); const i = e.tagName === 'IMG' ? e : e.querySelector('img'); return !!i && i.naturalHeight > i.naturalWidth; })()`));
  await foto('opinion-con-captura');
  await p.tocar(`[...document.querySelectorAll('[role=button]')].filter((e) => /^Enviar/.test(e.textContent.trim())).at(-1)`, 'Enviar');
  prueba('la opinión se envía', await p.ve(/¡Gracias! Lo hemos recibido/, 20000), (await p.texto()).match(/No se pudo[^\n]*/)?.[0] ?? '');
  const lista = await nube('/__prueba/objetos');
  if (preparada) prueba('y la imagen llega a su carpeta privada', lista.some((x) => x.includes(id)), lista);
  await p.clic('Cerrar', -1);
  await espera(500);
  await p.aria('Cerrar ajustes');
}

// ---------- Marcha ----------
console.log(`Dispositivo: ${m.nombre} · ${m.version}`);
const abiertos = [];
const abrirWeb = async (puerto, web) => { const s = await servir(puerto, join(webs, web)); abiertos.push(s); if (m.adb) m.adb('reverse', `tcp:${puerto}`, `tcp:${puerto}`); return pagina(s); };
const parte = async (nombre, f) => {
  if (!PARTES.includes(nombre)) return;
  try { await f(); } catch (e) { prueba(`${nombre}: la prueba se interrumpió`, false, e.stack?.slice(0, 700)); await foto(`interrumpida-${nombre}`); }
};
const B = 'window.__compilacion === "B"';
let normal;
await parte('uso', async () => { normal = await abrirWeb(5201, 'beta2'); await normal.calibrar(); await normal.abrir(); await uso(normal, 'Navegador'); });
await parte('conexion', async () => {
  // Si la parte anterior se cortó, se empieza de cero.
  if (!normal || !(await normal.js(`!!document.querySelector('[role=tab]')`).catch(() => false))) {
    normal ??= await abrirWeb(5201, 'beta2');
    await normal.sembrar();
    await normal.calibrar();
    await normal.abrir();
    await normal.ve(/Tu coach/, 60000);
  }
  await conexion(normal, 'Navegador', { siguiente: 'beta2b', marca: B });
});
await parte('beta1', async () => { const p = await abrirWeb(5202, 'beta1'); await p.calibrar(); await beta1(p, 'Navegador'); });
await parte('cuenta', async () => { if (m.adb) m.adb('reverse', 'tcp:54321', 'tcp:54321'); const p = await abrirWeb(5203, 'cuenta'); await p.calibrar(); await cuenta(p, 'Navegador'); });
const comun = { m, prueba, nota, foto, sinComprobar, espera, hasta };
// Pasada corta, solo si se pide: instala la beta.2 en el iPhone y mide el alto de la pantalla completa.
await parte('medidas', async () => { await instalarIphone({ ...comun, soloMedir: true }, await abrirWeb(5206, 'beta2')); });
await parte('instalada', async () => {
  const p = await abrirWeb(5204, 'beta1');
  const abierta = cual === 'iphone' ? await instalarIphone(comun, p) : await instalarAndroid(comun, p, await abrirWeb(5205, 'beta2'));
  if (!abierta) return;
  await beta1(p, 'Instalada', { yaAbierta: true });
  const alto = await p.js(`({ ventana: [innerWidth, innerHeight], pantalla: [screen.width, screen.height], app: document.getElementById('root').getBoundingClientRect().height })`);
  if (cual === 'iphone') prueba('instalada, la beta.2 ocupa toda la pantalla, sin franja abajo', alto.ventana[1] === alto.pantalla[1] && alto.app === alto.pantalla[1], alto);
  await p.recargar('localStorage.clear()');
  await uso(p, 'Instalada');
  await conexion(p, 'Instalada', { siguiente: 'beta2b', marca: B });
});
// Solo si se pide, y la última porque puede dejar parado el navegador: ¿bloquea la página la voz del sistema? Sin nada de FORJA por medio.
await parte('voz', async () => {
  const p = await abrirWeb(5207, 'beta2');
  await p.calibrar();
  await p.js(`(() => {
    const b = document.createElement('button');
    b.textContent = 'Voz'; b.style.cssText = 'position:fixed;top:30%;left:10%;width:80%;height:30%;font-size:40px';
    const avisar = (valor) => navigator.sendBeacon('/__sonda/apunte', JSON.stringify({ tipo: 'paso', valor }));
    const paso = async (nombre, f) => {
      avisar(nombre + ': empieza');
      await new Promise((r) => setTimeout(r, 300));
      const t0 = performance.now();
      let x; try { x = f(); } catch (e) { x = String(e); }
      avisar(nombre + ': la página ha estado parada ' + Math.round(performance.now() - t0) + ' ms' + (x === undefined ? '' : ' → ' + x));
    };
    b.onclick = async () => {
      await paso('speak', () => { const u = new SpeechSynthesisUtterance('Hola'); u.lang = 'es-ES'; ['start', 'end', 'error'].forEach((q) => u.addEventListener(q, (e) => avisar('evento ' + q + ' ' + (e.error ?? '')))); speechSynthesis.speak(u); });
      await paso('cancel', () => speechSynthesis.cancel());
      await paso('getVoices', () => speechSynthesis.getVoices().length + ' voces');
      avisar('fin');
    };
    document.body.append(b);
  })()`);
  const d = await p.js(`__sonda.apuntarA(document.querySelector('button'))`);
  await m.tocar(d.x, d.y).catch((e) => nota('el toque no vuelve:', e.message.slice(0, 200)));
  const acaba = await hasta(() => p.s.de('paso').includes('fin'), 240000);
  nota('voz sin FORJA:', p.s.de('paso'));
  prueba('la voz del sistema no deja parada la página (sin FORJA)', acaba && !p.s.de('paso').some((x) => +(x.match(/parada (\d+) ms/)?.[1] ?? 0) > 3000));
  await foto('voz');
});
// Solo si se pide: la voz grabada, que es la que se oye con el iPhone en silencio. Aquí no se puede oír, pero sí ver que el navegador la deja sonar.
await parte('grabada', async () => {
  const p = await abrirWeb(5208, 'beta2');
  await p.sembrar();
  await p.calibrar();
  await p.abrir();
  await p.ve(/Tu coach/, 60000);
  await p.clic('Empezar', 0);
  if (await p.ve(/¿Cómo estás hoy\?/, 3000)) await p.clic('Empezar', -1);
  await p.ve(/0 de \d+ series/);
  // Con una voz del móvil que no hace nada: si es de verdad, el simulador puede quedarse parado.
  await p.js(`(() => { if (window.speechSynthesis) Object.getPrototypeOf(speechSynthesis).speak = () => {}; else Object.defineProperty(window, 'speechSynthesis', { value: { speak() {}, cancel() {} } }); return 1; })()`);
  await p.aria('Coach por voz');
  prueba('pregunta si se oye la voz', await p.ve(/No la oigo/));
  await foto('voz-pregunta');
  await p.clic('No la oigo');
  const sonadas = () => p.s.de('grabada').filter((x) => x.que === 'suena');
  prueba('al tocar «No la oigo» suena el pitido y después la voz de FORJA', !!(await hasta(() => sonadas().length === 2, 20000)) && sonadas()[1].dura > 2, p.s.de('grabada'));
  await p.ve(/suena aunque el móvil esté en silencio/);
  await foto('voz-grabada');
  await p.aria('Serie 1 hecha');
  prueba('al marcar una serie, suena', !!(await hasta(() => sonadas().length === 3, 8000)), p.s.de('grabada'));
  for (let i = 0; i < 20; i++) {
    const [min, seg] = (await p.js(`document.querySelector('[role=timer]')?.textContent ?? '0:00'`)).split(':').map(Number);
    if (min * 60 + seg <= 20) break;
    await p.aria('Quitar 15 segundos');
  }
  // Lo importante: aquí nadie toca la pantalla, y el iPhone solo deja sonar a lo que ya empezó con un toque.
  prueba('al acabar el descanso suena sola, sin tocar nada', !!(await hasta(() => sonadas().length === 4, 40000)) && sonadas()[3].dura > 4, p.s.de('grabada'));
  prueba('y llega hasta el final', !!(await hasta(() => p.s.de('grabada').some((x) => x.que === 'fin' && x.dura > 4), 15000)), p.s.de('grabada'));
  p.sinErrores('voz grabada');
});
await m.cerrar();
for (const s of abiertos) s.cerrar();
console.log(`\n${m.nombre} · ${m.version}\n${bien} comprobaciones correctas, ${mal} fallos${noComprobado.length ? `, ${noComprobado.length} sin comprobar:\n  – ${noComprobado.join('\n  – ')}` : ''}`);
process.exit(mal ? 1 : 0);
