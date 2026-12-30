// Pruebas de la cola de ARENA (src/servidorArena.ts) con un servidor falso en memoria, sin red.
//   node --import ./scripts/pruebas/registrar.mjs --test scripts/pruebas/arena-cola.test.mjs
import AsyncStorage from '@react-native-async-storage/async-storage';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';

import { claveDia, datosIniciales } from '../../src/datos.ts';

register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'react-native') return { url: 'data:text/javascript,export const Platform = { OS: "pruebas" };', shortCircuit: true };
  if (s === './nube') return { url: 'data:text/javascript,export const sb = { rpc: (...a) => globalThis.__rpc(...a) }; export const usuarioActual = async () => (globalThis.__sesion ? { id: globalThis.__sesion } : null); export const usuarioGuardado = usuarioActual;', shortCircuit: true };
  return n(s, c);
}`)}`);
const A = await import('../../src/servidorArena.ts');
const P = await import('../../src/apodos.ts');

const SIN_RED = { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } };
const OK = { data: true, error: null };
const espera = (ms = 0) => new Promise((r) => setTimeout(r, ms));
let recibidas = [];
let responder = async () => OK;
globalThis.__rpc = async (nombre, args) => {
  const r = await responder(nombre, args);
  if (!r.error) recibidas.push([nombre, args]);
  return r;
};
let n = 0;
const entrar = async (uid = `u${++n}`) => { recibidas = []; responder = async () => OK; globalThis.__sesion = uid; A.iniciarCola(uid); await A.vaciarCola(true); return uid; };
const ses = (id, dias = 0) => ({ id, rutinaNombre: 'T', fecha: Date.now() - dias * 86400000 - 1000, minutos: 40, ejercicios: [{ nombre: 'Press', series: [{ peso: 50, reps: 8 }] }] });
const datos = (x = {}, arena) => ({ ...datosIniciales(), ...x, ...(arena ? { ajustes: { arena: { compartir: {}, apodo: 'Ana', visible: 'amigos', ...arena } } } : {}) });
const visibles = () => recibidas.filter(([f]) => f === 'actualizar_perfil').map(([, a]) => a.p_visible);
const entrenos = () => recibidas.filter(([f]) => f === 'registrar_entreno').map(([, a]) => a.p_id);

test('un cambio de privacidad hecho mientras se envía otra cosa llega al servidor', async () => {
  await entrar();
  responder = async () => { await espera(20); return OK; };
  await A.sincronizarArena(datos({ sesiones: [ses('s1')] }, { visible: 'amigos' }));
  await espera(5);
  await A.sincronizarArena(datos({ sesiones: [ses('s1')] }, { visible: 'nadie' }));
  await A.vaciarCola();
  assert.equal(visibles().at(-1), 'nadie');
  assert.deepEqual(entrenos(), ['s1'], 'y el entreno, una sola vez');
  assert.equal(await A.pendientes(), 0);
});

test('un cambio hecho justo mientras se envía el perfil anterior no se da por enviado', async () => {
  await entrar();
  let durante = async () => A.sincronizarArena(datos({}, { visible: 'nadie' }));
  responder = async (f) => { const g = durante; durante = null; if (g && f === 'actualizar_perfil') await g(); return OK; };
  await A.sincronizarArena(datos({}, { visible: 'amigos' }));
  await A.vaciarCola();
  assert.deepEqual(visibles(), ['amigos', 'nadie']);
  // Ida y vuelta sin red: al final llega lo último que se eligió.
  responder = async () => SIN_RED;
  await A.sincronizarArena(datos({}, { visible: 'amigos' }));
  await A.sincronizarArena(datos({}, { visible: 'nadie' }));
  await A.vaciarCola(true);
  responder = async () => OK;
  await A.vaciarCola(true);
  assert.equal(visibles().at(-1), 'nadie');
  const antes = recibidas.length;
  await A.sincronizarArena(datos({}, { visible: 'nadie' }));
  await A.vaciarCola(true);
  assert.equal(recibidas.length, antes, 'sin cambios no se vuelve a enviar');
});

test('sin red no se gasta ningún intento: el entreno espera lo que haga falta', async () => {
  const uid = await entrar();
  responder = async () => SIN_RED;
  await A.sincronizarArena(datos({ sesiones: [ses('s2')] }));
  for (let i = 0; i < 30; i++) await A.vaciarCola(true);
  assert.equal(await A.pendientes(), 2);
  assert.ok(!(await AsyncStorage.getItem(`forja:arena-enviado:${uid}`) ?? '').includes('s2'), 'no se da por enviado');
  responder = async () => OK;
  await A.vaciarCola(true);
  assert.deepEqual(entrenos(), ['s2']);
  assert.equal(await A.pendientes(), 0);
});

test('con la sesión sin renovar (o sin permiso) se espera; no se da nada por enviado', async () => {
  const uid = await entrar();
  globalThis.__sesion = null;
  await A.sincronizarArena(datos({ sesiones: [ses('s3')] }));
  await A.vaciarCola(true);
  assert.equal(recibidas.length, 0);
  globalThis.__sesion = uid;
  responder = async () => ({ data: null, error: { code: '42501', message: 'permission denied' } });
  for (let i = 0; i < 15; i++) await A.vaciarCola(true);
  responder = async () => OK;
  await A.vaciarCola(true);
  assert.deepEqual(entrenos(), ['s3']);
});

test('una petición que el servidor rechaza no bloquea las demás', async () => {
  await entrar();
  responder = async (f, a) => (a.p_id === 'malo' ? { data: null, error: { code: '22023', message: 'fecha fuera de plazo' } } : a.p_id === 'roto' ? { data: null, error: { code: 'XX000', message: 'interno' } } : OK);
  await A.sincronizarArena(datos({ sesiones: [ses('malo'), ses('roto'), ses('bueno')] }));
  for (let i = 0; i < 12; i++) await A.vaciarCola(true);
  assert.deepEqual(entrenos(), ['bueno']);
  assert.equal(await A.pendientes(), 0);
});

test('si el servidor no acepta el apodo, la privacidad se envía igualmente', async () => {
  await entrar();
  responder = async (f, a) => (a.p_apodo ? { data: null, error: { code: '22023', message: 'apodo no válido' } } : OK);
  await A.sincronizarArena(datos({}, { visible: 'nadie', apodo: 'Ana' }));
  await A.vaciarCola(true);
  assert.deepEqual(visibles(), ['nadie']);
  const llamadas = recibidas.length;
  await A.sincronizarArena(datos({}, { visible: 'nadie', apodo: 'Ana' }));
  await A.vaciarCola(true);
  assert.equal(recibidas.length, llamadas, 'y no se repite en cada cambio');
});

test('cambiar de cuenta a mitad de un envío no mezcla las colas', async () => {
  const uno = await entrar();
  let seguir;
  responder = () => new Promise((r) => { seguir = () => r(OK); });
  await A.sincronizarArena(datos({ sesiones: [ses('de-uno'), ses('de-uno-2')] }));
  await espera(5);
  const dos = `u${++n}`;
  globalThis.__sesion = dos;
  A.iniciarCola(dos);
  responder = async () => OK;
  seguir();
  await A.sincronizarArena(datos({ sesiones: [ses('de-dos')] }));
  await A.vaciarCola(true);
  await espera(10);
  assert.deepEqual(entrenos(), ['de-uno', 'de-dos']);
  assert.equal(await A.pendientes(), 0);
  const deUno = JSON.parse(await AsyncStorage.getItem(`forja:arena-cola:${uno}`));
  assert.deepEqual(deUno.map((x) => x.clave), ['e:de-uno-2', 'perfil'], 'lo de la primera cuenta espera a que vuelva');
});

test('la cola guardada por la versión anterior se sigue enviando', async () => {
  const uid = `u${++n}`;
  await AsyncStorage.setItem(`forja:arena-cola:${uid}`, JSON.stringify([
    { tipo: 'proteina', clave: `p:${claveDia()}`, args: { p_dia: claveDia() }, intentos: 3, despues: Date.now() + 9e6 },
    { tipo: 'perfil', clave: 'perfil', args: { p_visible: 'nadie', p_compartir: {} } },
  ]));
  await entrar(uid);
  assert.deepEqual(recibidas.map(([f]) => f), ['marcar_dia_proteina', 'actualizar_perfil']);
  assert.equal(await A.pendientes(), 0);
});

test('solicitarAmistad: «no-encontrado» se trata como el error de perfil no encontrado', async () => {
  await entrar();
  responder = async () => ({ data: 'no-encontrado', error: null });
  await assert.rejects(A.solicitarAmistad({ codigo: 'AAAA' }), (e) => e.code === 'P0002' && A.textoError(e) === 'No se ha encontrado. Revisa el código o el apodo.');
  responder = async () => ({ data: 'enviada', error: null });
  assert.equal(await A.solicitarAmistad({ codigo: 'AAAA' }), 'enviada');
});

const ID = '3636abcd-1111-4222-8333-444455556666';
const perfilNube = (apodo) => async (f, a) => (f === 'mi_perfil' ? { data: { id: ID, apodo, codigo: 'FORJA-AAAAAA' }, error: null } : a?.p_apodo === 'F0RJA' ? { data: null, error: { code: '22023', message: 'apodo no válido' } } : OK);
const apodos = () => recibidas.filter(([f]) => f === 'actualizar_perfil').map(([, a]) => a.p_apodo);

test('apodo: solo cuenta como automático el que pone el servidor a esa cuenta', () => {
  assert.equal(P.apodoAutomatico({ id: ID, apodo: 'Atleta-3636' }), true);
  for (const apodo of ['Atleta-80CE', 'Atleta-3636 ', 'atleta-3636', 'Skyalz']) assert.equal(P.apodoAutomatico({ id: ID, apodo }), false, apodo);
});

test('apodo: se pregunta a quien tiene el automático, y deja de preguntarse al elegirlo o al decir «Ahora no»', async () => {
  for (const cerrar of [() => P.guardarApodo('Ana'), () => P.apodoPreguntado()]) {
    await entrar();
    responder = perfilNube('Atleta-3636');
    assert.deepEqual(await P.mirarApodo('Tú'), { actual: 'Atleta-3636', sugerido: '', error: '' });
    assert.ok(await P.mirarApodo('Tú'), 'si no contesta, se vuelve a preguntar');
    await cerrar();
    const antes = recibidas.length;
    assert.equal(await P.mirarApodo('Tú'), null);
    assert.equal(recibidas.length, antes, 'y ya no se consulta al servidor');
  }
  await entrar(); // otra cuenta en el mismo móvil
  responder = perfilNube('Atleta-3636');
  assert.ok(await P.mirarApodo('Tú'));
});

test('apodo: a quien ya lo tiene no se le pregunta', async () => {
  await entrar();
  responder = perfilNube('Skyalz');
  assert.equal(await P.mirarApodo('Tú'), null);
  assert.deepEqual(apodos(), []);
});

test('apodo: el que se eligió en el móvil y no llegó se envía sin preguntar; si no vale, se explica', async () => {
  await entrar();
  responder = perfilNube('Atleta-3636');
  assert.equal(await P.mirarApodo('Ana'), null);
  assert.deepEqual(apodos(), ['Ana']);
  await entrar();
  responder = perfilNube('Atleta-3636');
  const r = await P.mirarApodo('F0RJA');
  assert.equal(r.sugerido, 'F0RJA');
  assert.match(r.error, /no vale/);
});

test('apodo: sin conexión no se pregunta (no se podría guardar), y se pregunta la próxima vez', async () => {
  await entrar();
  responder = async () => SIN_RED;
  await assert.rejects(P.mirarApodo('Tú'));
  await assert.rejects(P.guardarApodo('Ana'), (e) => /Sin conexión/.test(P.errorApodo(e)));
  responder = perfilNube('Atleta-3636');
  assert.ok(await P.mirarApodo('Tú'));
});
