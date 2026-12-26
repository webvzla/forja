// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Prueba LOCAL de extremo a extremo de las situaciones raras en las que se podían perder datos o quedarse atascado:
// cerrar sesión sin conexión, entrar con una red lenta, datos de otra cuenta, dos pestañas, almacenamiento lleno, copias incompletas,
// un entreno ligero en un dispositivo nuevo, el botón «atrás» y la política de seguridad de la página.
// NO usa Supabase real ni cuentas reales. Se ejecuta con `npm run pruebas:web -- robustez`.
import { cuenta, dispositivo, escenario, espera, hasta, nube, pasar, prueba } from './navegador.mjs';

const demo = await escenario('demo');
const comidas = (x) => JSON.stringify(x?.comida ?? {});
const SESION = 'sb-127-auth-token';
const enEntrar = (d) => d.ve(/Entra en tu cuenta/, 15000);

await pasar({
  'cerrar sesión sin conexión': async () => {
    const d = await dispositivo('salir');
    const s = await cuenta('robustez1@prueba.local');
    await d.conSesion(s, demo);
    await d.ir();
    await d.ve(/Tu coach/);
    await hasta(async () => (await nube(s.user.id))?.sesiones?.length, 15000);
    d.red('cortada');
    await d.apuntarComida('Tortilla sin subir');
    await d.clic('Coach', -1);
    await d.clic('Cerrar sesión', 0);
    prueba('salir sin conexión: avisa de que hay cambios sin guardar en la cuenta', await d.ve(/Hay cambios sin guardar en tu cuenta/, 12000), (await d.texto()).slice(-300));
    await d.clic('Seguir con la sesión abierta');
    prueba('salir sin conexión: si se cancela, no se pierde nada', comidas(await d.local()).includes('Tortilla sin subir') && !!(await d.guardado(SESION)));
    await d.clic('Cerrar sesión', 0);
    await d.ve(/Hay cambios sin guardar en tu cuenta/, 12000);
    await d.atras();
    prueba('salir sin conexión: «atrás» en ese aviso equivale a seguir, no a cerrar', !!(await d.guardado(SESION)) && comidas(await d.local()).includes('Tortilla sin subir') && /Tu coach/.test(await d.texto()) && !/Hay cambios sin guardar/.test(await d.texto()));
    await d.clic('Cerrar sesión', 0);
    await d.ve(/Hay cambios sin guardar en tu cuenta/, 12000);
    await d.clic('Cerrar y perder lo último');
    prueba('salir sin conexión: al insistir, sale la pantalla de entrar', await enEntrar(d));
    prueba('salir sin conexión: la sesión ya no queda guardada en el dispositivo', (await d.guardado(SESION)) === null);
    d.red('bien');
    await d.recargar();
    await espera(2500);
    prueba('salir sin conexión: al recargar con red NO se vuelve a entrar solo', await enEntrar(d), (await d.texto()).slice(0, 150));
  },

  'cerrar sesión con conexión': async () => {
    const d = await dispositivo('salir-con-red');
    const s = await cuenta('robustez2@prueba.local');
    await d.conSesion(s, demo);
    await d.ir();
    await d.ve(/Tu coach/);
    await d.apuntarComida('Tortilla de última hora');
    await d.clic('Coach', -1);
    await d.clic('Cerrar sesión', 0);
    prueba('salir con conexión: sale sin preguntar', await enEntrar(d));
    prueba('salir con conexión: lo último se ha subido antes', comidas(await nube(s.user.id)).includes('Tortilla de última hora'));
  },

  'rutina a medio escribir al cerrar sesión': async () => {
    const d = await dispositivo('borrador');
    const s = await cuenta('robustez5@prueba.local');
    await d.conSesion(s, { ...demo, rutinas: [] });
    await d.ir();
    await d.ve(/Tu coach/);
    await d.clic('Rutinas', -1);
    await d.clic('+ Nueva rutina', 0);
    await d.escribir('Nombre de la rutina', 'Rutina privada');
    await d.clic('Coach', -1);
    await d.clic('Rutinas', -1);
    prueba('rutina a medias: sigue ahí al cambiar de pestaña', (await d.js(`document.querySelector('[aria-label="Nombre de la rutina"]')?.value`)) === 'Rutina privada');
    await d.clic('Coach', -1);
    await d.clic('Cerrar sesión', 0);
    await enEntrar(d);
    await d.clic('Usar sin cuenta (solo en este móvil)');
    await d.clic('Rutinas', -1);
    prueba('rutina a medias: al cerrar sesión no la ve la siguiente persona', /Mis rutinas/.test(await d.texto()) && !(await d.js(`!!document.querySelector('[aria-label="Nombre de la rutina"]')`)), (await d.texto()).slice(0, 200));
  },

  'datos de otra cuenta': async () => {
    const d = await dispositivo('otra');
    const a = await cuenta('robustez3@prueba.local');
    const b = await cuenta('robustez4@prueba.local');
    await d.conSesion(b, demo, { 'mi-gym:dueno': a.user.id });
    await d.ir();
    prueba('datos de otra cuenta: pregunta si importarlos', await d.ve(/Datos de otra cuenta en este dispositivo/, 15000));
    await d.recargar();
    await espera(1500);
    prueba('datos de otra cuenta: si se cierra sin contestar, vuelve a preguntar', await d.ve(/Datos de otra cuenta en este dispositivo/, 15000));
    await d.clic('Importarlos a esta cuenta');
    prueba('datos de otra cuenta: al importarlos están todos los entrenos', (await hasta(async () => (await d.local())?.sesiones.length === demo.sesiones.length, 8000)) !== null);
  },

  'dos pestañas sin cuenta': async () => {
    const a = await dispositivo('pestanas');
    await a.preparar({ 'mi-gym:sin-cuenta': '1', 'mi-gym:v1': demo });
    await a.ir();
    await a.ve(/Tu coach/);
    const b = await a.otraPestana();
    await b.ir();
    await b.ve(/Tu coach/);
    await a.apuntarComida('Desde la primera');
    await espera(600);
    await b.apuntarComida('Desde la segunda');
    await espera(600);
    const x = comidas(await a.local());
    prueba('dos pestañas: lo apuntado en cada una se conserva', x.includes('Desde la primera') && x.includes('Desde la segunda'), x.slice(-300));
    await espera(1500);
    const g1 = await a.guardado('mi-gym:v1'); await espera(1500);
    prueba('dos pestañas: no se quedan guardando en bucle', g1 === (await a.guardado('mi-gym:v1')));
  },

  'almacenamiento lleno': async () => {
    const d = await dispositivo('lleno');
    await d.preparar({ 'mi-gym:sin-cuenta': '1', 'mi-gym:v1': demo });
    await d.ir();
    await d.ve(/Tu coach/);
    await d.js(`(() => { let t = 'x'.repeat(1 << 20), i = 0; while (t) { try { localStorage.setItem('relleno' + i++, t); } catch { t = t.slice(0, t.length >> 1); } } })()`);
    await d.apuntarComida('No cabe '.repeat(6));
    prueba('almacenamiento lleno: avisa de que no se está guardando y ofrece una copia', (await d.ve(/No queda sitio en este navegador/)) && /Guardar una copia/.test(await d.texto()));
    await d.foto('almacenamiento-lleno');
    await d.js(`Object.keys(localStorage).filter((k) => k.startsWith('relleno')).forEach((k) => localStorage.removeItem(k))`);
    await d.apuntarComida('Ahora sí cabe');
    prueba('almacenamiento lleno: al liberar espacio se guarda todo y el aviso se va', comidas(await d.local()).includes('Ahora sí cabe') && comidas(await d.local()).includes('No cabe') && !/No queda sitio/.test(await d.texto()), { hoy: Object.values((await d.local()).comida).at(-1), pantalla: (await d.texto()).slice(0, 200) });
    await d.foto('almacenamiento-liberado');
  },

  'datos dañados': async () => {
    const d = await dispositivo('danados');
    await d.preparar({ 'mi-gym:sin-cuenta': '1', 'mi-gym:v1': { ...demo, agua: null, comida: 'no es una lista', sesiones: [...demo.sesiones, {}, null] } });
    await d.ir();
    prueba('datos con forma inesperada: la app abre igual', await d.ve(/Tu coach/));
    await d.clic('Comida', -1);
    prueba('datos con forma inesperada: Comida funciona', /proteína/i.test(await d.texto()) && !/Algo ha fallado/.test(await d.texto()));
    prueba('datos con forma inesperada: los entrenos buenos siguen', (await d.local()).sesiones.length === demo.sesiones.length);
    await d.preparar({ 'mi-gym:sin-cuenta': '1', 'mi-gym:v1': JSON.stringify(demo).slice(0, 5000) });
    await d.ir();
    prueba('datos cortados: se explica y se ofrece descargarlos', await d.ve(/no se ha podido leer/i), (await d.texto()).slice(0, 300));
  },

  'entreno ligero en un dispositivo nuevo': async () => {
    const d = await dispositivo('ligero');
    await d.preparar({ 'mi-gym:sin-cuenta': '1', 'mi-gym:v1': { ...demo, sesiones: [], animo: {}, activo: null } });
    await d.ir();
    await d.ve(/Tu coach/);
    await d.clic('Empezar', 0);
    await d.clic('Mal', 0); await d.clic('Baja', 0);
    await d.clic('Empezar día ligero');
    await d.clic('Serie 1 hecha', 0, true);
    await d.clic('Terminar', 0);
    await d.clic('Terminar y guardar');
    prueba('entreno ligero el primer día: se guarda', (await hasta(async () => (await d.local())?.sesiones.length === 1, 6000)) !== null, (await d.texto()).slice(0, 200));
    prueba('entreno ligero el primer día: sale el resumen y no un error', /Entreno guardado/.test(await d.texto()) && !/Algo ha fallado/.test(await d.texto()));
  },

  'botón atrás': async () => {
    const d = await dispositivo('atras');
    await d.preparar({ 'mi-gym:sin-cuenta': '1', 'mi-gym:v1': demo });
    await d.ir();
    await d.ve(/Tu coach/);
    await d.clic('Ajustes y apariencia', 0, true);
    await d.clic('Qué hay de nuevo', 0).catch(() => d.clic('🔔 Qué hay de nuevo', 0));
    await espera(400);
    await d.atras();
    prueba('atrás: cierra solo lo de encima (Novedades) y deja Ajustes', !(await d.js(`!!document.querySelector('[aria-label="Cerrar novedades"]')`)) && (await d.js(`!!document.querySelector('[aria-label="Cerrar ajustes"]')`)));
    await d.atras();
    prueba('atrás: otra vez cierra Ajustes', !(await d.js(`!!document.querySelector('[aria-label="Cerrar ajustes"]')`)) && /Tu coach/.test(await d.texto()));
    await d.clic('Progreso', -1);
    await d.atras();
    prueba('atrás: desde otra pestaña vuelve a Coach', (await d.js(`document.querySelector('[role=tab][aria-label=Coach]').getAttribute('aria-selected')`)) === 'true');
    prueba('atrás: la app sigue abierta', (await d.js('location.href')).startsWith('http'));
  },

  'política de seguridad': async () => {
    const d = await dispositivo('csp');
    await d.preparar({ 'mi-gym:sin-cuenta': '1', 'mi-gym:v1': demo });
    await d.ir();
    await d.ve(/Tu coach/);
    await d.js(`(() => { const s = document.createElement('script'); s.textContent = 'window.__malo = 1'; document.head.appendChild(s); const i = document.createElement('div'); i.innerHTML = '<img src="nada.png" onerror="window.__malo = 2">'; document.body.appendChild(i); })()`);
    await espera(500);
    prueba('seguridad: un script colado en la página no se ejecuta', (await d.js('window.__malo ?? null')) === null);
  },
}, { aLaVez: 3 });
