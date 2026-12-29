const CACHE = "forja-4e736641da66";
const ARCHIVOS = ["./","./_expo/static/js/web/index-bc384aeb5b136dc2cca2dd5424cb6453.js","./academia/CREDITOS.md","./academia/aperturas-mancuernas-1.webp","./academia/aperturas-mancuernas-2.webp","./academia/crunch-polea-1.webp","./academia/crunch-polea-2.webp","./academia/curl-barra-1.webp","./academia/curl-barra-2.webp","./academia/curl-femoral-1.webp","./academia/curl-femoral-2.webp","./academia/curl-mancuernas-1.webp","./academia/curl-mancuernas-2.webp","./academia/dominadas-1.webp","./academia/dominadas-2.webp","./academia/elevacion-gemelos-1.webp","./academia/elevacion-gemelos-2.webp","./academia/elevacion-piernas-1.webp","./academia/elevacion-piernas-2.webp","./academia/elevaciones-laterales-1.webp","./academia/elevaciones-laterales-2.webp","./academia/encogimientos-1.webp","./academia/encogimientos-2.webp","./academia/extension-triceps-mancuerna-1.webp","./academia/extension-triceps-mancuerna-2.webp","./academia/extension-triceps-polea-1.webp","./academia/extension-triceps-polea-2.webp","./academia/flexiones-1.webp","./academia/flexiones-2.webp","./academia/flexiones-pies-elevados-1.webp","./academia/flexiones-pies-elevados-2.webp","./academia/fondos-paralelas-1.webp","./academia/fondos-paralelas-2.webp","./academia/fondos-silla-1.webp","./academia/fondos-silla-2.webp","./academia/jalon-al-pecho-1.webp","./academia/jalon-al-pecho-2.webp","./academia/peso-muerto-rumano-1.webp","./academia/peso-muerto-rumano-2.webp","./academia/plancha-lateral-1.webp","./academia/plancha-lateral-2.webp","./academia/prensa-1.webp","./academia/prensa-2.webp","./academia/press-con-mancuernas-1.webp","./academia/press-con-mancuernas-2.webp","./academia/press-de-banca-1.webp","./academia/press-de-banca-2.webp","./academia/press-en-maquina-1.webp","./academia/press-en-maquina-2.webp","./academia/press-hombros-mancuernas-1.webp","./academia/press-hombros-mancuernas-2.webp","./academia/press-inclinado-mancuernas-1.webp","./academia/press-inclinado-mancuernas-2.webp","./academia/press-militar-1.webp","./academia/press-militar-2.webp","./academia/puente-gluteo-1.webp","./academia/puente-gluteo-2.webp","./academia/pullover-mancuerna-1.webp","./academia/pullover-mancuerna-2.webp","./academia/remo-barra-1.webp","./academia/remo-barra-2.webp","./academia/remo-invertido-1.webp","./academia/remo-invertido-2.webp","./academia/remo-mancuerna-1.webp","./academia/remo-mancuerna-2.webp","./academia/remo-polea-1.webp","./academia/remo-polea-2.webp","./academia/rueda-abdominal-1.webp","./academia/rueda-abdominal-2.webp","./academia/sentadilla-1.webp","./academia/sentadilla-2.webp","./academia/subidas-cajon-1.webp","./academia/subidas-cajon-2.webp","./academia/zancadas-1.webp","./academia/zancadas-2.webp","./apple-touch-icon.png","./favicon.ico","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./index.html","./manifest.json","./metadata.json"];

self.addEventListener('install', (e) => {
  // cache: 'reload' salta la caché HTTP del navegador: así no se guarda una copia antigua de la portada.
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(ARCHIVOS.map((u) => fetch(new Request(u, { cache: 'reload' })).then((r) => { if (!r.ok) throw new Error(u); return c.put(u, r); })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k.startsWith('forja-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // siempre de la red: es el aviso de versión nueva
  if (e.request.mode === 'navigate') {
    // Con mala cobertura la petición no falla: se queda colgada. A los 3 segundos se abre la copia guardada, si la hay.
    const red = fetch(e.request.url, { cache: 'no-cache' });
    const copia = new Promise((r) => setTimeout(r, 3000)).then(() => caches.match('./')).then((r) => r || red);
    e.respondWith(Promise.race([red, copia]).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
