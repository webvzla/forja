// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Prueba LOCAL de extremo a extremo de lo que rodea a la cuenta: cambiar la contraseña desde el correo, borrar la cuenta (con sus
// capturas de opiniones) y lo que queda en un móvil que usan varias personas.
// NO usa Supabase real ni cuentas reales. Se ejecuta con `npm run pruebas:web -- cuenta`.
import { randomUUID } from 'node:crypto';

import { API, cuenta, dispositivo, escenario, espera, hasta, http, nube, pasar, prueba, sql } from './navegador.mjs';

const demo = await escenario('demo');
const PREVIA = 'mi-gym:v1:copia-pre-beta';
const APARTADOS = 'mi-gym:v1:otra-cuenta';
const enlace = async (correo) => (await fetch(`${API}/__prueba/enlace?correo=${encodeURIComponent(correo)}`, { headers: { 'x-prueba': 'si' } })).json();
const entra = async (correo, clave) => !!(await http('/auth/v1/token?grant_type=password', { email: correo, password: clave })).access_token;
const existe = async (id) => (await sql('select count(*)::int as n from auth.users where id = $1', [id]))[0].n === 1;
const capturas = async (id) => (await sql(`select count(*)::int as n from storage.objects where name like $1`, [`${id}/%`]))[0].n;
const ajustes = async (d) => { await d.clic('Coach', -1); await d.clic('Ajustes y apariencia', 0, true); await d.ve(/FORJA BETA/); };
const pedirBorrado = async (d) => {
  await d.clic('Coach', -1);
  await d.ve(/Datos guardados en la nube|Sin conexión/, 15000); // la línea del estado está encima: si cambia al tocar, mueve el botón y se toca otro
  await d.clic('Borrar mi cuenta', 0);
  await d.ve(/¿Borrar tu cuenta\?/);
  await d.clic('Sí, borrar todo');
};

await pasar({
  'contraseña nueva desde el correo': async () => {
    const d = await dispositivo('clave');
    await cuenta('cuenta1@prueba.local');
    await d.preparar({});
    await d.ir();
    await d.ve(/Entra en tu cuenta/);
    await d.clic('¿Olvidaste la contraseña?');
    await d.escribir('Email', 'cuenta1@prueba.local');
    await d.clic('Enviarme un enlace');
    await d.ve(/te llegará un enlace/);
    const e = await enlace('cuenta1@prueba.local');
    await d.ir(`?code=${e?.codigo}`);
    await d.ve(/Nueva contraseña/, 10000);
    await espera(3000);
    const t = await d.texto();
    prueba('el enlace del correo abre «Nueva contraseña» y ahí se queda', /Nueva contraseña/.test(t) && /Guardar contraseña/.test(t), t.slice(0, 200));
    prueba('el código del enlace no se queda en la dirección', !/code=/.test(await d.js('location.href')));
    await d.escribir('Contraseña', 'otra-clave-de-prueba-2');
    await d.clic('Guardar contraseña');
    prueba('al guardarla se entra en la app', (await hasta(async () => !/Nueva contraseña/.test(await d.texto()), 10000)) !== null);
    prueba('la contraseña nueva vale y la vieja ya no', (await entra('cuenta1@prueba.local', 'otra-clave-de-prueba-2')) && !(await entra('cuenta1@prueba.local', 'secreto-de-prueba-1')));
    await d.recargar();
    await espera(3000);
    prueba('al volver a abrir no se pide otra vez', !/Nueva contraseña/.test(await d.texto()), (await d.texto()).slice(0, 200));
  },

  'contraseña nueva en un móvil lento': async () => {
    const d = await dispositivo('clave-lento');
    await cuenta('cuenta7@prueba.local');
    await d.preparar({});
    await d.ir();
    await d.ve(/Entra en tu cuenta/);
    await d.clic('¿Olvidaste la contraseña?');
    await d.escribir('Email', 'cuenta7@prueba.local');
    await d.clic('Enviarme un enlace');
    await d.ve(/te llegará un enlace/);
    const e = await enlace('cuenta7@prueba.local');
    // React reparte su trabajo con MessageChannel: retrasándolo, el servidor contesta antes de que la app esté montada.
    await d.cmd('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const envia = MessagePort.prototype.postMessage; MessagePort.prototype.postMessage = function (...a) { setTimeout(() => envia.apply(this, a), performance.now() < 4000 ? 700 : 0); }; })()` });
    await d.ir(`?code=${e?.codigo}`);
    await hasta(async () => /Nueva contraseña|Tu coach|Crea tu plan|Empezar/.test(await d.texto()), 20000);
    await espera(3000);
    prueba('en un móvil lento también se pide la contraseña nueva', /Guardar contraseña/.test(await d.texto()), (await d.texto()).slice(0, 200));
  },

  'borrar la cuenta cuando el almacén no deja borrar capturas': async () => {
    await sql(`drop policy if exists "prueba: ver lo mío" on storage.objects`);
    await sql(`drop policy if exists "prueba: borrar lo mío" on storage.objects`);
    const d = await dispositivo('borrar-1');
    const s = await cuenta('cuenta2@prueba.local');
    await sql(`insert into storage.objects (bucket_id, name) values ('opiniones-adjuntos', $1), ('opiniones-adjuntos', $2)`, [`${s.user.id}/${randomUUID()}.png`, `${s.user.id}/${randomUUID()}.jpg`]);
    await d.conSesion(s, demo);
    await d.ir();
    await d.ve(/Tu coach/);
    await hasta(async () => (await nube(s.user.id))?.sesiones?.length, 15000);
    await pedirBorrado(d);
    prueba('avisa de que quedan capturas sin borrar, y aún no se ha borrado nada', (await d.ve(/2 capturas/, 10000)) && (await existe(s.user.id)), (await d.texto()).slice(-300));
    await d.clic('Cancelar', -1);
    prueba('si se cancela, la cuenta sigue', (await existe(s.user.id)) && /Tu coach/.test(await d.texto()));
    await pedirBorrado(d);
    await d.ve(/2 capturas/, 10000);
    await d.clic('Borrar la cuenta igualmente');
    prueba('si se insiste, se borra la cuenta', (await d.ve(/Entra en tu cuenta/, 10000)) && !(await existe(s.user.id)));
  },

  'borrar la cuenta con sus capturas': async () => {
    await sql(`create policy "prueba: ver lo mío" on storage.objects for select to authenticated using ((storage.foldername(name))[1] = (select auth.uid())::text)`);
    await sql(`create policy "prueba: borrar lo mío" on storage.objects for delete to authenticated using ((storage.foldername(name))[1] = (select auth.uid())::text)`);
    const d = await dispositivo('borrar-2');
    const s = await cuenta('cuenta3@prueba.local');
    const otra = await cuenta('cuenta4@prueba.local');
    for (const id of [s.user.id, s.user.id, otra.user.id]) await sql(`insert into storage.objects (bucket_id, name) values ('opiniones-adjuntos', $1)`, [`${id}/${randomUUID()}.png`]);
    await d.conSesion(s, demo, { [PREVIA]: demo });
    await d.ir();
    await d.ve(/Tu coach/);
    await hasta(async () => (await nube(s.user.id))?.sesiones?.length, 15000);
    d.red('cortada');
    await pedirBorrado(d);
    await d.ve(/No se pudo borrar/, 15000);
    prueba('sin conexión no se borra nada: ni la cuenta ni las capturas', (await existe(s.user.id)) && (await capturas(s.user.id)) === 2);
    d.red('bien');
    await d.ve(/Datos guardados en la nube/, 15000);
    await pedirBorrado(d);
    prueba('se borra la cuenta sin preguntar nada más', (await d.ve(/Entra en tu cuenta/, 10000)) && !(await existe(s.user.id)), (await d.texto()).slice(-300));
    prueba('sus capturas también, y las de otra persona no', (await capturas(s.user.id)) === 0 && (await capturas(otra.user.id)) === 1);
    const quedan = await d.js(`JSON.stringify(Object.entries(localStorage).filter(([, v]) => v.includes(${JSON.stringify(demo.sesiones[0].id)}) || v.includes(${JSON.stringify(s.user.id)})).map(([k]) => k))`);
    prueba('en el dispositivo no queda nada de esa persona', quedan === '[]', quedan);
  },

  // Va después del caso anterior: usa sus permisos para ver y borrar lo propio en el almacén.
  'cerrar «Ayuda y opiniones» a medio enviar': async () => {
    const d = await dispositivo('opinion');
    const s = await cuenta('cuenta8@prueba.local');
    await d.conSesion(s, demo);
    await d.ir();
    await d.ve(/Tu coach/);
    const opinar = async (texto) => {
      await ajustes(d);
      await d.clic('💬 Ayuda y opiniones');
      await d.escribir('Tu mensaje', texto);
      await d.clic('📎 Añadir una captura');
      await d.js(`(async () => {
        const l = Object.assign(document.createElement('canvas'), { width: 40, height: 40 }); l.getContext('2d').fillRect(0, 0, 40, 40);
        const t = new DataTransfer(); t.items.add(new File([await new Promise((si) => l.toBlob(si, 'image/png'))], 'captura.png', { type: 'image/png' }));
        const i = document.querySelector('[data-forja=captura]'); i.files = t.files; i.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await d.ve(/Quitar la captura/, 10000);
    };
    const cerrar = async () => { await d.clic('Cerrar ayuda y opiniones', 0, true); await d.clic('Cerrar ajustes', 0, true); };
    const guardadas = async () => (await sql('select o.adjunto, exists (select 1 from storage.objects x where x.name = o.adjunto) as esta from public.beta_opiniones o where o.user_id = $1', [s.user.id]));
    // La opinión tarda en llegar y mientras tanto se cierra la pantalla.
    await d.js(`(() => { const pide = window.fetch; window.fetch = async (...a) => { if (String(a[0]?.url ?? a[0]).includes('enviar_opinion')) await new Promise((l) => setTimeout(l, window.__tarda ?? 0)); return pide(...a); }; window.__tarda = 3000; })()`);
    await opinar('Se cierra a medias');
    await d.clic('Enviar', -1);
    await hasta(async () => (await capturas(s.user.id)) === 1, 8000);
    await cerrar();
    await hasta(async () => (await guardadas()).length === 1, 10000);
    await espera(1500);
    const g = await guardadas();
    prueba('la opinión llega, y con su captura', g.length === 1 && g[0].esta, g);
    // Si no llega a enviarse, la captura no se queda guardada.
    await d.js(`(() => { const pide = window.fetch; window.fetch = async (...a) => { if (String(a[0]?.url ?? a[0]).includes('enviar_opinion')) throw new TypeError('sin red'); return pide(...a); }; })()`);
    await opinar('Esta no llega');
    await d.clic('Enviar', -1);
    await hasta(async () => (await capturas(s.user.id)) === 2, 8000);
    await cerrar();
    prueba('si no se llega a enviar, la captura se borra', (await hasta(async () => (await capturas(s.user.id)) === 1, 8000)) !== null && (await guardadas()).length === 1, await capturas(s.user.id));
  },

  'móvil compartido': async () => {
    const d = await dispositivo('compartido');
    const a = await cuenta('cuenta5@prueba.local');
    const b = await cuenta('cuenta6@prueba.local');
    await d.conSesion(a, demo, { [PREVIA]: demo, 'mi-gym:beta-v1': { v: 1, conDatos: true, visto: true } });
    await d.ir();
    await d.ve(/Tu coach/);
    await ajustes(d);
    prueba('la copia previa a la beta la ve su dueño', /copia previa a la beta/.test(await d.texto()));
    await d.recargar();
    await d.ve(/Tu coach/);
    await hasta(async () => (await nube(a.user.id))?.sesiones?.length, 15000);
    await d.clic('Cerrar sesión', 0);
    await d.ve(/Entra en tu cuenta/, 10000);
    const restos = await d.js(`JSON.stringify(Object.entries(localStorage).filter(([, v]) => v.includes(${JSON.stringify(demo.sesiones[0].id)})).map(([k]) => k))`);
    prueba('al cerrar sesión no quedan entrenos en el dispositivo (salvo la copia previa a la beta)', restos === JSON.stringify([PREVIA]), restos);
    // Entra otra persona, y el dispositivo tenía además datos sin cuenta de alguien.
    await d.js(`localStorage.setItem('mi-gym:v1', ${JSON.stringify(JSON.stringify(demo))}); localStorage.setItem('mi-gym:dueno', 'otra-persona')`);
    await d.recargar();
    await d.ve(/Entra en tu cuenta/, 10000);
    await d.escribir('Email', 'cuenta6@prueba.local');
    await d.escribir('Contraseña', 'secreto-de-prueba-1');
    await d.clic('Entrar', -1);
    await d.ve(/Datos de otra cuenta en este dispositivo/, 15000);
    await d.clic('No importar');
    prueba('los datos de otra persona no se mezclan con los de quien entra', !((await nube(b.user.id))?.sesiones?.length), (await nube(b.user.id))?.sesiones?.length);
    await d.js(`localStorage.setItem('mi-gym:v1', ${JSON.stringify(JSON.stringify(demo))})`); // con perfil hecho, para llegar a Ajustes
    await d.recargar();
    await d.ve(/Tu coach/, 10000);
    await ajustes(d);
    const t = await d.texto();
    prueba('la copia previa a la beta de la persona anterior no se le ofrece a la siguiente', !/copia previa a la beta/.test(t), t.slice(-500));
    prueba('los datos apartados se pueden descargar o borrar desde Ajustes', /Descargar los datos apartados/.test(t) && /Borrar los datos apartados/.test(t));
    await d.clic('Borrar los datos apartados');
    await d.clic('Borrarlos');
    prueba('al borrarlos ya no quedan en el dispositivo', (await d.guardado(APARTADOS)) === null && !/datos apartados/.test(await d.texto()));
  },
}, { aLaVez: 1 });
