// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Prueba LOCAL de extremo a extremo del apodo de Arena: se pide al entrar a quien aún tiene el automático, se guarda en el servidor, y
// se puede cambiar después. NO usa Supabase real ni cuentas reales. Se ejecuta con `npm run pruebas:web -- apodo`.
import { cuenta, dispositivo, escenario, espera, hasta, pasar, prueba, sql } from './navegador.mjs';

const demo = await escenario('demo');
const sinApodo = { ...demo, ajustes: { ...demo.ajustes, arena: undefined } };
const enNube = async (id) => (await sql('select apodo from public.perfiles where id = $1', [id]))[0]?.apodo;
const PIDE = /Elige tu apodo/;
const abrir = async (nombre, correo, datos = sinApodo, ruta = '') => {
  const d = await dispositivo(nombre);
  const s = await cuenta(correo);
  await d.conSesion(s, datos);
  await d.ir(ruta);
  await d.ve(/Tu coach|Arena/, 15000);
  return { d, id: s.user.id, s };
};
const aArena = async (d) => { await d.clic('Coach', -1); await d.clic('Arena', -1); };

await pasar({
  'cuenta nueva': async () => {
    const { d, id, s } = await abrir('nueva', 'apodo1@prueba.local');
    const automatico = await enNube(id);
    prueba('(de partida, la cuenta tiene el apodo automático)', /^Atleta-[0-9A-F]{4}$/.test(automatico), automatico);
    await aArena(d);
    prueba('al entrar en Arena sale «Elige tu apodo», y no el ranking', (await d.ve(PIDE)) && !/Esta semana/.test(await d.texto()), (await d.texto()).slice(0, 200));
    prueba('dice quién lo verá y cómo te verán si no eliges', /Así te verán los demás/.test(await d.texto()) && (await d.texto()).includes(automatico));
    await d.foto('elige');
    await d.clic('Guardar apodo');
    prueba('sin escribir nada, lo pide', await d.ve(/Escribe tu apodo\./));
    for (const malo of ['X', 'Forja', 'F0RJA']) {
      await d.escribir('Tu apodo en Arena', malo);
      await d.clic('Guardar apodo');
      prueba(`«${malo}» no vale, y lo explica`, (await d.ve(/Ese apodo no vale/)) && (await enNube(id)) === automatico, (await d.texto()).slice(0, 400));
    }
    await d.foto('no-vale');
    await d.escribir('Tu apodo en Arena', '  Leo   Ruiz ');
    await d.clic('Guardar apodo');
    prueba('al guardarlo se entra en Arena', await d.ve(/Esta semana llevas/), (await d.texto()).slice(0, 200));
    prueba('y el servidor ya lo tiene, sin espacios de más', (await enNube(id)) === 'Leo Ruiz', await enNube(id));
    prueba('Arena enseña cómo te ven', /Te ven como\s*Leo Ruiz/.test(await d.texto()), (await d.texto()).slice(0, 500));
    await d.foto('dentro');
    await aArena(d);
    prueba('no se vuelve a preguntar', (await d.ve(/Esta semana llevas/)) && !PIDE.test(await d.texto()));

    await d.clic('Cambiar apodo', 0, true);
    await d.escribir('Tu apodo en Arena', 'Leo');
    await d.foto('cambiar');
    await d.clic('Guardar');
    prueba('se puede cambiar desde el Top', (await d.ve(/Te ven como\s*Leo\n/)) && (await enNube(id)) === 'Leo', await enNube(id));
    await d.clic('👥 Amigos');
    await d.ve(/FORJA-[A-Z0-9]{6}/);
    prueba('y en Amigos sale el mismo', /Te ven como\s*Leo\n/.test(await d.texto()));
    await espera(5000); // la sincronización normal envía después las preferencias
    prueba('la sincronización no lo pisa', (await enNube(id)) === 'Leo' && (await d.local()).ajustes.arena.apodo === 'Leo', await enNube(id));

    const otro = await dispositivo('otro-movil');
    await otro.conSesion(s, sinApodo);
    await otro.ir();
    await otro.ve(/Tu coach/, 15000);
    await aArena(otro);
    prueba('en otro móvil no se pregunta a quien ya lo eligió', (await otro.ve(/Esta semana llevas/)) && !PIDE.test(await otro.texto()), (await otro.texto()).slice(0, 200));
  },

  'ahora no': async () => {
    const { d, id } = await abrir('ahora-no', 'apodo2@prueba.local');
    const automatico = await enNube(id);
    await aArena(d);
    await d.ve(PIDE);
    await d.clic('Ahora no');
    prueba('«Ahora no» deja entrar', await d.ve(/Esta semana llevas/));
    await d.recargar();
    await d.ve(/Tu coach/, 15000);
    await aArena(d);
    prueba('y no insiste, ni al volver a abrir la app', (await d.ve(/Esta semana llevas/)) && !PIDE.test(await d.texto()));
    prueba('pero arriba queda un botón para elegirlo', /Elegir apodo/.test(await d.texto()) && (await d.texto()).includes(automatico));
    await d.foto('sin-elegir');
    await d.clic('Elegir apodo');
    await d.escribir('Tu apodo en Arena', 'Marta');
    await d.clic('Guardar');
    prueba('que funciona', (await d.ve(/Te ven como\s*Marta\n/)) && (await enNube(id)) === 'Marta', await enNube(id));
  },

  'con invitación': async () => {
    const uno = await cuenta('apodo3@prueba.local');
    const codigo = (await sql('select codigo from public.perfiles where id = $1', [uno.user.id]))[0].codigo;
    const { d } = await abrir('invitado', 'apodo4@prueba.local', sinApodo, `?amigo=${codigo}`);
    if (!(await d.ve(PIDE, 6000))) await aArena(d);
    prueba('quien llega con una invitación elige antes su apodo', await d.ve(PIDE), (await d.texto()).slice(0, 200));
    await d.escribir('Tu apodo en Arena', 'Nora');
    await d.clic('Guardar apodo');
    prueba('y después sigue teniendo la invitación', await d.ve(/Te han invitado/), (await d.texto()).slice(0, 300));
    await d.clic('Enviar solicitud');
    await d.ve(/Solicitud enviada/);
    const visto = await sql('select p.apodo from public.amistades a join public.perfiles p on p.id = a.de where a.para = $1', [uno.user.id]);
    prueba('y la solicitud llega con su apodo', visto[0]?.apodo === 'Nora', visto);
  },

  'sin conexión': async () => {
    const { d, id } = await abrir('sin-red', 'apodo5@prueba.local');
    d.red('muerta');
    await aArena(d);
    prueba('si la red no contesta, Arena no se queda esperando', (await hasta(async () => /Ranking|Top/.test(await d.texto()) && !/Entrando en Arena/.test(await d.js('document.body.innerHTML')), 9000)) !== null, (await d.texto()).slice(0, 200));
    d.red('bien');
    await aArena(d);
    prueba('y se pregunta cuando vuelve', await d.ve(PIDE, 15000), (await d.texto()).slice(0, 200));
    d.red('cortada');
    await d.escribir('Tu apodo en Arena', 'Iria');
    await d.clic('Guardar apodo');
    prueba('si falla al guardar, lo dice y no pierde lo escrito', (await d.ve(/Sin conexión\. Inténtalo/, 15000)) && (await d.js('document.querySelector("[aria-label=\'Tu apodo en Arena\']").value')) === 'Iria', (await d.texto()).slice(0, 300));
    d.red('bien');
    const t0 = Date.now();
    await d.clic('Guardar apodo');
    prueba('y al volver la red se guarda', (await d.ve(/Esta semana llevas/, 15000)) && (await enNube(id)) === 'Iria', { nube: await enNube(id), pantalla: (await d.texto()).slice(0, 400), ms: Date.now() - t0 });
  },
});
