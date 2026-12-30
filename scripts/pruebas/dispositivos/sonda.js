// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// SOLO PRUEBAS. Se añade a una copia compilada de la web (nunca a la publicada) para mirar desde dentro lo que pasa en un navegador
// de verdad: errores, bloqueos de la política de contenido, medidas de la pantalla, sonido, voz, pantalla encendida… No cambia lo que
// hace la app: llama siempre a la función original y solo apunta el resultado. Recibe preguntas de la prueba por el mismo servidor que
// sirve la web, así que funciona igual en Safari, en Chrome y con la app instalada en la pantalla de inicio.
(function () {
  if (window.__sonda) return;
  let yo = Math.random().toString(36).slice(2);
  let hechas = {};
  let S = (window.__sonda = { yo: yo, toque: null, objetivo: null, archivo: null, sinSelector: false, instalada: navigator.standalone === true || matchMedia('(display-mode: standalone)').matches });

  function enviar(ruta, cuerpo) {
    return fetch('/__sonda/' + ruta, { method: 'POST', body: JSON.stringify(cuerpo), cache: 'no-store' });
  }
  function apuntar(tipo, valor) {
    enviar('apunte', { tipo: tipo, valor: valor, instalada: S.instalada }).catch(function () {});
  }

  // ---- Errores ----
  window.addEventListener('error', function (e) {
    let t = e.target;
    if (t && t !== window && (t.src || t.href)) return /__sonda/.test(t.src || '') ? undefined : apuntar('recurso', t.src || t.href);
    apuntar('error', (e.message || 'error') + ' @ ' + (e.filename || '') + ':' + e.lineno + ' ' + ((e.error && e.error.stack) || '').slice(0, 300));
  }, true);
  window.addEventListener('unhandledrejection', function (e) { apuntar('error', 'promesa: ' + ((e.reason && (e.reason.stack || e.reason.message)) || e.reason)); });
  document.addEventListener('securitypolicyviolation', function (e) { apuntar('csp', e.violatedDirective + ' ' + e.blockedURI + ' ' + e.sourceFile + ':' + e.lineNumber); });
  let errorConsola = console.error;
  console.error = function () { apuntar('consola', Array.prototype.map.call(arguments, String).join(' ').slice(0, 300)); return errorConsola.apply(console, arguments); };

  // ---- Lo que la app pide al dispositivo ----
  let AC = window.AudioContext || window.webkitAudioContext;
  if (AC) {
    let Contexto = function () {
      let c = new AC();
      S.audio = c;
      let crear = c.createOscillator.bind(c);
      c.createOscillator = function () {
        let n = crear();
        let empezar = n.start.bind(n);
        n.start = function (t) {
          apuntar('sonido', { estado: c.state, reloj: c.currentTime });
          n.addEventListener('ended', function () { apuntar('sonido-fin', { estado: c.state, reloj: c.currentTime }); });
          return empezar(t);
        };
        return n;
      };
      return c;
    };
    window.AudioContext = Contexto;
  }
  let envolver = function (objeto, nombre, tipo, dato) {
    if (!objeto || !objeto[nombre]) return;
    let original = objeto[nombre];
    objeto[nombre] = function () {
      let args = arguments;
      let gesto = navigator.userActivation ? navigator.userActivation.isActive : null;
      let r = original.apply(this, args);
      if (r && r.then) r.then(function () { apuntar(tipo, { bien: true, gesto: gesto, dato: dato && dato(args) }); }, function (e) { apuntar(tipo, { bien: false, gesto: gesto, error: e && e.name + ': ' + e.message, dato: dato && dato(args) }); });
      return r;
    };
  };
  envolver(window.WakeLock && WakeLock.prototype, 'request', 'pantalla');
  envolver(Navigator.prototype, 'share', 'compartir', function (a) { let x = a[0] || {}; return { texto: x.text, archivos: (x.files || []).map(function (f) { return f.name + ' ' + f.type + ' ' + f.size; }) }; });
  envolver(window.Clipboard && Clipboard.prototype, 'writeText', 'copiar', function (a) { return a[0]; });
  if (window.speechSynthesis) {
    // En el prototipo: Safari descarta lo que se cuelga del propio objeto.
    let prototipo = Object.getPrototypeOf(speechSynthesis), decir = prototipo.speak;
    prototipo.speak = function (u) {
      ['start', 'end', 'error'].forEach(function (x) { u.addEventListener(x, function (e) { apuntar('voz', { que: x, texto: u.text, error: e.error }); }); });
      apuntar('voz', { que: 'pedida', texto: u.text });
      return decir.call(this, u);
    };
  }
  // La voz grabada del coach: cada vez que se pide que suene, si el móvil la deja y cuánto dura.
  let sonarAudio = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    let a = this;
    a.onended = function () { apuntar('grabada', { que: 'fin', dura: a.duration }); };
    let r = sonarAudio.call(a);
    r.then(function () { apuntar('grabada', { que: 'suena', dura: a.duration, muda: a.muted }); }, function (e) { apuntar('grabada', { que: 'error', error: e && e.name + ': ' + e.message }); });
    return r;
  };
  let pulsarArchivo = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file') { S.archivo = this; if (S.sinSelector) return undefined; this.addEventListener('change', function () { apuntar('archivo', Array.prototype.map.call(this.files, function (f) { return { nombre: f.name, tipo: f.type, bytes: f.size }; })); }); }
    return pulsarArchivo.call(this);
  };
  let descargar = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.download) apuntar('descarga', this.download); return descargar.call(this); };
  // Entrega un archivo al último selector abierto, como si la persona lo hubiera elegido.
  S.entregar = function (archivo) { let d = new DataTransfer(); d.items.add(archivo); S.archivo.files = d.files; S.archivo.dispatchEvent(new Event('change', { bubbles: true })); return S.archivo ? true : false; };
  // Lo mismo con una imagen de verdad de la carpeta «muestras».
  S.entregarMuestra = async function (nombre) {
    let r = await fetch('/__sonda/muestras/' + nombre), datos = await r.arrayBuffer();
    S.entregar(new File([datos], nombre, { type: r.headers.get('content-type') }));
    return S.archivo.files[0] ? S.archivo.files[0].size : 0;
  };

  // ---- Toques ----
  let anotarToque = function (e) {
    let p = e.touches ? e.touches[0] : e;
    S.toque = { x: p.clientX, y: p.clientY, bien: !!S.objetivo && (S.objetivo === e.target || S.objetivo.contains(e.target) || e.target.contains(S.objetivo)), que: (e.target.getAttribute && e.target.getAttribute('aria-label')) || (e.target.textContent || '').slice(0, 40) };
  };
  addEventListener('pointerdown', anotarToque, true);
  // Que el dedo llegue no basta: el botón solo hace algo si el navegador lo da por «clic» y no lo cancela.
  ['click', 'pointercancel'].forEach(function (x) { addEventListener(x, function () { if (S.toque) S.toque.fin = x; }, true); });

  // ---- Buscar y medir ----
  let visible = function (e) { let r = e.getBoundingClientRect(); if (!r.width || !r.height) return false; let c = getComputedStyle(e); return c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity !== 0; };
  S.buscar = function (t, i, aria) {
    let l = Array.prototype.filter.call(document.querySelectorAll(aria ? '[aria-label]' : 'div,span,a,h1,h2,h3'), function (e) { return aria ? e.getAttribute('aria-label') === t : e.children.length === 0 && e.textContent.trim() === t; }).filter(visible);
    return l.at(i || 0) || null;
  };
  // Con el teclado abierto, iOS mueve la ventana entera y las posiciones que da ya son las de lo que se ve; en los demás hay que
  // descontar lo que se ha desplazado la parte visible.
  let enIos = /iPhone|iPad/.test(navigator.userAgent);
  let desplazado = function () { let v = visualViewport; return enIos ? { x: 0, y: 0 } : { x: v.offsetLeft, y: v.offsetTop }; };
  let pausa = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  // Lleva el elemento a la vista y dice dónde está dentro de lo que se ve (con el teclado abierto, solo una parte).
  S.apuntarA = async function (e) {
    if (!e) return null;
    e.scrollIntoView({ block: 'center' });
    let antes = null;
    for (let n = 0; n < 12; n++) { await pausa(80); let a = e.getBoundingClientRect(); if (antes && Math.abs(a.top - antes.top) < 0.5 && Math.abs(a.left - antes.left) < 0.5) break; antes = a; }
    let r = e.getBoundingClientRect(), v = desplazado();
    S.objetivo = e; S.toque = null;
    let x = r.x + r.width / 2, y = r.y + r.height / 2;
    let encima = document.elementFromPoint(x, y);
    return { x: x - v.x, y: y - v.y, cx: x, cy: y, tapado: encima && !(e === encima || e.contains(encima) || encima.contains(e)) ? (encima.getAttribute('aria-label') || encima.textContent || encima.tagName).slice(0, 60) : null };
  };
  S.zonas = function () {
    let d = document.createElement('div');
    d.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(d);
    let c = getComputedStyle(d), z = { arriba: parseFloat(c.paddingTop), derecha: parseFloat(c.paddingRight), abajo: parseFloat(c.paddingBottom), izquierda: parseFloat(c.paddingLeft) };
    d.remove();
    return z;
  };
  let nombreDe = function (e) { return (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 40); };
  let PULSABLES = 'button,a[href],input,textarea,select,[role=button],[role=tab],[role=checkbox],[role=radio],[role=switch],[role=link]';
  S.medir = async function () {
    let ancho = innerWidth, alto = innerHeight, z = S.zonas(), v = visualViewport;
    let m = { ancho: ancho, alto: alto, zonas: z, pantalla: [screen.width, screen.height], dpr: devicePixelRatio, escala: v.scale, anchoDocumento: document.documentElement.scrollWidth, desplazado: [scrollX, scrollY], fuera: [], campos: [], pequenos: [], bajoBarra: [], cuantos: 0 };
    // En iPhone `scrollX` devuelve lo pedido hasta que el sistema lo corrige: se mira un instante después.
    scrollTo(60, scrollY);
    for (let n = 0; n < 8; n++) { await pausa(250); m.seMueveDeLado = Math.round(scrollX); if (!m.seMueveDeLado) break; }
    scrollTo(0, 0);
    // Con una pantalla o diálogo encima, solo cuenta lo de encima.
    let modales = document.querySelectorAll('[aria-modal=true]');
    let raiz = modales.length ? modales[modales.length - 1] : document.body;
    Array.prototype.forEach.call(raiz.querySelectorAll('*'), function (e) {
      if (!visible(e)) return;
      let r = e.getBoundingClientRect();
      if (r.right > ancho + 1 || r.left < -1) m.fuera.push(nombreDe(e) + ' [' + Math.round(r.left) + '–' + Math.round(r.right) + ']');
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && parseFloat(getComputedStyle(e).fontSize) < 16) m.campos.push(nombreDe(e) + ' ' + getComputedStyle(e).fontSize);
      if (!e.matches(PULSABLES)) return;
      m.cuantos++;
      if (r.width < 43.5 || r.height < 43.5) m.pequenos.push(nombreDe(e) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
      // ¿Queda algo pulsable debajo de la hora o de la barra de inicio? Solo lo que está fijo: lo que se desplaza puede pasar por ahí.
      let fijo = true;
      for (let p = e.parentElement; p && fijo; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) fijo = false;
      if (fijo && r.top < alto && r.bottom > 0 && (r.top < z.arriba - 1 || r.bottom > alto - z.abajo + 1 || r.left < z.izquierda - 1 || r.right > ancho - z.derecha + 1)) m.bajoBarra.push(nombreDe(e) + ' [' + Math.round(r.top) + '–' + Math.round(r.bottom) + ']');
    });
    return m;
  };
  // Dónde está el campo con el foco respecto a lo que se ve de verdad (sin lo que tapa el teclado).
  S.foco = function () {
    let e = document.activeElement, v = visualViewport, d = desplazado(), r = e && e.getBoundingClientRect();
    // Lo que queda a la vista después de los recortes de sus contenedores (la barra del descanso, la de pestañas…) y del teclado.
    let a = Math.max(r.top, d.y), b = Math.min(r.bottom, d.y + v.height);
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowY !== 'visible') { let q = p.getBoundingClientRect(); a = Math.max(a, q.top); b = Math.min(b, q.bottom); }
    return { seVe: r.height ? Math.max(0, Math.round((b - a) / r.height * 100) / 100) : 0, campo: e && e.getAttribute('aria-label'), arriba: r && Math.round(r.top - d.y), abajo: r && Math.round(r.bottom - d.y), visto: Math.round(v.height), innerHeight: innerHeight, documento: document.documentElement.clientHeight, escala: v.scale, desplazado: [Math.round(scrollX), Math.round(scrollY), Math.round(v.offsetTop)] };
  };

  // ---- Preguntas de la prueba ----
  S.hacer = function (id, f) {
    if (!hechas[id]) hechas[id] = Promise.resolve().then(f).then(function (v) { return { v: v === undefined ? null : v }; }, function (e) { return { e: String((e && e.stack) || e) }; });
    // Si la respuesta se pierde por el camino, el servidor repite la orden: no se ejecuta otra vez, solo se contesta otra vez.
    hechas[id].then(function (r) { return enviar('respuesta/' + id, r); }).catch(function () {}).then(esperar);
  };
  // Un rato sin preguntar nada. Chrome no busca un service worker nuevo mientras la página no para de pedir cosas, y esta sonda no para.
  let mudaHasta = 0;
  S.callar = function (ms) { mudaHasta = Date.now() + ms; };
  function esperar() {
    if (Date.now() < mudaHasta) return setTimeout(esperar, mudaHasta - Date.now());
    fetch('/__sonda/espera?yo=' + yo + '&instalada=' + (S.instalada ? 1 : 0), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (o) {
        if (!o.id) return setTimeout(esperar, 50);
        if (hechas[o.id]) return S.hacer(o.id);
        let e = document.createElement('script');
        e.src = '/__sonda/orden/' + o.id + '.js';
        e.onload = function () { e.remove(); };
        e.onerror = function () { e.remove(); setTimeout(esperar, 300); };
        document.head.appendChild(e);
      }, function () { setTimeout(esperar, 400); });
  }
  enviar('hola', { yo: yo, instalada: S.instalada, url: location.href, ua: navigator.userAgent }).catch(function () {});
  esperar();
})();
