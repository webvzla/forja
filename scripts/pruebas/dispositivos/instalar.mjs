// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// SOLO PRUEBAS. Instalar FORJA en la pantalla de inicio como lo hace una persona, con los menús del propio sistema, y abrirla desde
// su icono. De paso se apunta cómo se llama cada paso: es lo que tiene que decir la guía de src/Instalar.tsx.
const NOMBRE = 'FORJA BETA';

// Qué alto da iOS a la app instalada con cada forma de pedirlo: con la barra de estado transparente, `100%` se queda corto.
async function medidas({ nota, foto, espera }, p) {
  if (await p.hay('Entendido')) await p.clic('Entendido');
  for (const css of ['', 'min-height: calc(100% + env(safe-area-inset-top))', 'height: 100vh', 'height: 100lvh', 'height: calc(100% + env(safe-area-inset-top))']) {
    await p.js(`(document.documentElement.style.cssText = ${JSON.stringify(css)}, 1)`);
    await espera(1200);
    nota(css || 'tal cual', await p.js(`(() => {
      const f = document.createElement('div'), u = document.createElement('div');
      f.style.cssText = 'position:fixed;inset:0;visibility:hidden'; u.style.cssText = 'position:absolute;visibility:hidden;width:1px';
      document.body.append(f, u);
      const alto = (x) => { u.style.height = x; return u.getBoundingClientRect().height; };
      const r = { ventana: innerHeight, documento: document.documentElement.clientHeight, app: document.getElementById('root').getBoundingClientRect().height, fijo: f.getBoundingClientRect().height, visible: visualViewport.height, vh: alto('100vh'), dvh: alto('100dvh'), svh: alto('100svh'), lvh: alto('100lvh'), pantalla: screen.height, zonas: __sonda.zonas(), desplazado: scrollY };
      f.remove(); u.remove();
      return r;
    })()`));
    await foto(`alto-${css.replace(/[^a-z0-9]+/g, '-') || 'tal-cual'}`);
  }
}

export async function instalarIphone({ m, prueba, nota, foto, espera, hasta, soloMedir }, p) {
  console.log('\nInstalar en el iPhone');
  await p.calibrar();
  await p.abrir();
  await p.ve(/Crea tu plan/, 60000);
  if (await p.hay('Entendido')) await p.clic('Entendido');
  await espera(1500);
  await foto('safari-barra');
  const boton = (nombres) => `type == 'XCUIElementTypeButton' AND visible == 1 AND label IN {${nombres.map((x) => `'${x}'`).join(', ')}}`;
  const pasos = [];
  const pulsar = async (nombre, predicado, max, porElemento = false) => { const e = await m.nativo(predicado, max); if (!e) return false; const r = await m.rect(e); pasos.push(`${await m.nombreDe(e)} (${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)})`); if (!(await m.pulsarNativo(predicado, 1000, porElemento))) return false; await espera(2500); await foto(`instalar-${nombre}`); return true; };
  const deLaPagina = new Set(await m.etiquetas());
  const nuevas = async () => (await m.etiquetas()).filter((x) => !deLaPagina.has(x)).slice(0, 60);
  const compartir = boton(['Compartir', 'Share']);
  if (!(await pulsar('compartir', compartir, 3000))) {
    nota('en la barra de Safari no hay «Compartir» a la vista; hay:', (await m.etiquetas('Button')).slice(0, 40));
    await pulsar('mas', boton(['Más', 'More', 'Más opciones', 'Menú de página', 'Page Menu', 'Menú de la página']), 4000);
    nota('tras «Más»:', await nuevas());
    await pulsar('compartir', `label IN {'Compartir', 'Share', 'Compartir…', 'Share…'} AND visible == 1`, 4000);
  }
  // La hoja de compartir puede tardar en salir; si no sale, se pide otra vez.
  const hoja = `label IN {'Copiar', 'Copy', 'Ver más', 'View More'} AND visible == 1`;
  if (!(await m.nativo(hoja, 8000))) { await pulsar('mas', boton(['Más', 'More', 'Menú de página', 'Page Menu']), 2000); await pulsar('compartir', `label IN {'Compartir', 'Share', 'Compartir…', 'Share…'} AND visible == 1`, 4000); await m.nativo(hoja, 8000); }
  nota('en el menú de compartir:', await nuevas());
  const anadir = `label IN {'Añadir a pantalla de inicio', 'Agregar a inicio', 'Añadir a la pantalla de inicio', 'Add to Home Screen'} AND visible == 1`;
  let ok = await pulsar('anadir-a-inicio', anadir, 3000, true);
  for (let i = 0; i < 4 && !ok; i++) {
    // Si la hoja se ha cerrado sola, se vuelve a abrir.
    if (!(await m.nativo(hoja, 1500))) { nota('la hoja de compartir se ha cerrado: se abre otra vez'); await pulsar('mas', boton(['Más', 'More', 'Menú de página', 'Page Menu']), 2000); await pulsar('compartir', `label IN {'Compartir', 'Share', 'Compartir…', 'Share…'} AND visible == 1`, 4000); await m.nativo(hoja, 8000); ok = await pulsar('anadir-a-inicio', anadir, 1500, true); if (ok) break; }
    // Sigue escondida: «Ver más», deslizar la hoja hacia arriba o tocar el dibujo de encima del texto, como haría la persona.
    const mas = await m.nativo(`label IN {'Ver más', 'View More'} AND visible == 1`, 1500);
    const r = mas && await m.rect(mas);
    if (r) nota('«Ver más»:', await m.tipoDe(mas), r);
    if (r && i !== 1) {
      if (i === 0) await m.clicNativo(mas); else await m.tocarPantalla(r.x + r.width / 2, r.y - 20);
      pasos.push('Ver más');
    } else {
      const z = await m.tamano();
      const y = r ? r.y - 100 : z.height * 0.8;
      await m.arrastrar(z.width / 2, y, z.width / 2, z.height * 0.15, 0.3);
      pasos.push('(deslizar)');
    }
    await espera(2000);
    await foto(`instalar-ver-mas-${i + 1}`);
    ok = await pulsar('anadir-a-inicio', anadir, 2500, true);
  }
  if (!prueba('Safari ofrece «Añadir a pantalla de inicio»', ok, await nuevas())) return false;
  nota('en la hoja de añadir:', (await m.etiquetas('Button|StaticText|TextField|Switch')).filter((x) => !deLaPagina.has(x)).slice(0, 30));
  prueba('y se añade a la pantalla de inicio', await pulsar('anadir', boton(['Añadir', 'Agregar', 'Add']), 5000, true));
  nota('pasos de verdad:', pasos.join(' → '));
  await espera(1500);
  await foto('pantalla-de-inicio');

  const icono = async () => m.nativo(`type == 'XCUIElementTypeIcon' AND label == '${NOMBRE}'`, 6000);
  m.volver = async () => {
    for (let i = 0; i < 4; i++) {
      const e = await icono();
      if (e) { const r = await m.rect(e), z = await m.tamano(); if (r.x >= 0 && r.x + r.width <= z.width) { await m.pulsar(e); await espera(1500); return; } }
      const z = await m.tamano();
      await m.arrastrar(z.width * 0.85, z.height * 0.5, z.width * 0.15, z.height * 0.5, 0.15);
      await espera(1000);
    }
    throw new Error(`no encuentro el icono de ${NOMBRE} en la pantalla de inicio`);
  };
  m.cerrarApp = async () => {
    // Cerrarla como una persona: abrir el selector de apps y deslizarla hacia arriba. Terminar su proceso no siempre vale.
    const { bundleId } = await m.enPrimerPlano();
    await m.terminar(bundleId).catch(() => {});
    await m.inicio();
  };
  m.reabrir = () => m.volver();
  await m.inicio();
  p.s.escucharA((x) => x.instalada);
  await p.s.nueva(() => m.volver());
  prueba('el icono abre FORJA', await hasta(() => p.js('1').catch(() => null), 15000));
  nota('app en primer plano:', (await m.enPrimerPlano()).bundleId);
  await espera(1500);
  await p.medirOrigen(0.3);
  const x = await p.js(`({ modo: matchMedia('(display-mode: standalone)').matches, ios: navigator.standalone, ventana: [innerWidth, innerHeight], pantalla: [screen.width, screen.height], zonas: __sonda.zonas(), alto: document.getElementById('root').getBoundingClientRect().height, vacia: !localStorage.getItem('mi-gym:v1') || !JSON.parse(localStorage.getItem('mi-gym:v1')).perfil })`);
  nota(x);
  await foto('instalada');
  // La beta.1 dejaba una franja vacía abajo: aquí solo se mira que se abra como app. El alto se comprueba ya con la beta.2.
  prueba('se abre como app, sin las barras de Safari', x.modo && x.ios === true && x.ventana[0] === x.pantalla[0], x);
  if (soloMedir) prueba('la app llega hasta el borde de abajo (sin franja vacía)', x.alto >= x.pantalla[1] - 1, x);
  if (soloMedir) await medidas({ nota, foto, espera }, p);
  return true;
}

export async function instalarAndroid({ m, prueba, nota, foto, sinComprobar, espera, hasta }, p, nueva) {
  console.log('\nInstalar en Android');
  // Con el plan ya creado: la tarjeta «Instala Forja» sale en Coach.
  await nueva.sembrar();
  await nueva.calibrar();
  await nueva.abrir();
  await nueva.ve(/Tu coach/, 60000);
  await hasta(() => nueva.js(`navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === 'activated')`), 30000);
  const { errors, url } = await m.cdp('Page.getAppManifest', {}, (t) => t.url.startsWith(nueva.url));
  prueba('Chrome entiende el manifest sin avisos', !errors.length && /manifest/.test(url), errors);
  const fallos = (await m.cdp('Page.getInstallabilityErrors', {}, (t) => t.url.startsWith(nueva.url))).installabilityErrors;
  prueba('cumple los criterios de instalación de Chrome', fallos.length === 0, fallos);
  if (await nueva.hay('Entendido')) await nueva.clic('Entendido');
  let ofrece = await hasta(() => nueva.js('!!window.__instalar'), 35000);
  if (!ofrece) { await nueva.recargar(); ofrece = await hasta(() => nueva.js('!!window.__instalar'), 35000); if (ofrece) nota('la oferta de Chrome llega a la segunda visita'); }
  prueba('Chrome avisa a la app de que se puede instalar', ofrece);
  if (ofrece && prueba('y la app enseña su botón «Instalar Forja»', await nueva.ve(/Instalar Forja/, 5000))) {
    await nueva.clic('Instalar Forja');
    await espera(2500);
    await foto('instalar-dialogo');
    nota('en pantalla:', (await m.etiquetas()).slice(0, 25));
    const si = await m.nativo(/^(Instalar|Install)$/, 6000);
    if (prueba('el botón abre el diálogo de instalación de Android', si)) { await m.tecla(4); await espera(1000); }
  }
  // Desde el menú de Chrome, con la beta.1: es la que tiene instalada la gente.
  await p.calibrar();
  await p.abrir();
  await p.ve(/Crea tu plan/, 60000);
  if (await p.hay('Entendido')) await p.clic('Entendido');
  await hasta(() => p.js(`navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === 'activated')`), 30000);
  const deLaPagina = new Set(await m.etiquetas());
  const menu = await m.nativo(/opciones|options|Personaliza y controla|Customize and control/i, 8000);
  if (menu) await m.pulsar(menu);
  await espera(1500);
  await foto('menu-de-chrome');
  nota('menú de Chrome:', (await m.etiquetas()).filter((x) => !deLaPagina.has(x)).slice(0, 40), 'se abre con:', menu?.texto ?? 'no lo encuentro');
  const anadir = await m.nativo(/^(Instalar aplicación|Instalar app|Install app|Añadir a pantalla de inicio|Añadir a la pantalla de inicio|Add to Home screen)/i, 6000);
  if (!prueba('el menú de Chrome ofrece instalarla', anadir)) return false;
  nota('se llama:', anadir.texto);
  await m.pulsar(anadir);
  await espera(2500);
  await foto('instalar-menu');
  nota('después:', (await m.etiquetas()).filter((x) => !deLaPagina.has(x)).slice(0, 25));
  for (let i = 0; i < 3; i++) { const b = await m.nativo(/^(Instalar|Install|Añadir|Add|Añadir automáticamente|Añadir a la pantalla de inicio|Add to home screen|Agregar)$/i, 5000); if (!b) break; nota('pulso:', b.texto); await m.pulsar(b); await espera(3000); await foto(`instalar-paso-${i + 1}`); }
  await espera(8000);
  await m.inicio();
  await espera(1500);
  await foto('pantalla-de-inicio');
  // El icono nuevo puede quedar en otra página de la pantalla de inicio.
  const buscarIcono = async () => { for (let i = 0; i < 4; i++) { const e = await m.nativo(new RegExp(`^${NOMBRE}`), 4000); const z = await m.tamano(); if (e && e.x > 0 && e.x < z.width) return e; await m.arrastrar(z.width * 0.85, z.height * 0.45, z.width * 0.15, z.height * 0.45, 0.15); await espera(1200); } return null; };
  const icono = await buscarIcono();
  await foto('icono-en-inicio');
  if (!icono) { sinComprobar('app instalada en Android', 'el emulador no ha dejado el icono en la pantalla de inicio'); return false; }
  m.volver = async () => { await m.inicio(); const e = await buscarIcono(); if (!e) throw new Error('no encuentro el icono'); await m.pulsar(e); await espera(1500); };
  m.reabrir = () => m.volver();
  p.s.escucharA((x) => x.instalada);
  const abre = await p.s.nueva(() => m.volver(), 25000).then(() => true, () => false);
  await foto('instalada');
  if (!abre) { sinComprobar('app instalada en Android', `el icono no la abre a pantalla completa en el emulador (${await m.enPrimerPlano()})`); return false; }
  await espera(1500);
  await p.medirOrigen(0.3);
  const x = await p.js(`({ modo: matchMedia('(display-mode: standalone)').matches, ventana: [innerWidth, innerHeight], pantalla: [screen.width, screen.height], zonas: __sonda.zonas() })`);
  nota(x);
  prueba('se abre como app, sin la barra de direcciones', x.modo, x);
  return true;
}
