// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Lo que entra de fuera (copias que se restauran) y lo que sale (hoja de cálculo), y la copia previa en un dispositivo que usan varias
// personas.
//   node --import ./scripts/pruebas/registrar.mjs --test scripts/pruebas/entradas.test.mjs
import AsyncStorage from '@react-native-async-storage/async-storage';
import assert from 'node:assert/strict';
import test from 'node:test';

import { COPIA_MAX_BYTES, anotarDuenoPrevia, copiaPreBeta, datosIniciales, leerCopia, limpiar, olvidarCopiaPreBeta } from '../../src/datos.ts';
import { fusionarDatos, registrarCambios } from '../../src/fusion.ts';
import { textoCSV } from '../../src/web.ts';
import { escenarios } from './escenarios.mjs';

const AHORA = Date.now();
const demo = JSON.parse(JSON.stringify(escenarios.demo()));
const anidado = (n) => '['.repeat(n) + ']'.repeat(n);

test('una copia hecha por FORJA se lee entera, sin cambiar nada', () => {
  const guardada = registrarCambios(datosIniciales(), { ...datosIniciales(), ...demo }, AHORA - 1000);
  const texto = JSON.stringify(guardada, null, 2);
  assert.ok(texto.length < COPIA_MAX_BYTES / 4, 'una copia normal queda muy por debajo del tope');
  assert.deepEqual(leerCopia(texto, AHORA), JSON.parse(texto));
});

test('lo que no es una copia, o viene anidado hasta bloquear la app, no se acepta', () => {
  for (const t of ['', 'hola', 'null', '[]', '{}', '{"rutinas":[]}', '{"rutinas":[1],"sesiones":["x"]}']) assert.equal(leerCopia(t), null, t);
  for (const n of [100, 7000, 200000]) assert.equal(leerCopia(`{"rutinas":[],"sesiones":[],"raro":${anidado(n)}}`), null, `${n} niveles`);
});

test('una copia no puede cambiar cómo se comportan los objetos de la app', () => {
  const x = leerCopia('{"rutinas":[],"sesiones":[],"__proto__":{"intruso":1},"comida":{"__proto__":[{"id":"a","nombre":"x","proteina":1,"kcal":1}],"2026-01-01":[]},"medidas":{"__proto__":[{"fecha":1,"max":2}]},"ajustes":{"__proto__":{"intruso":1}}}');
  const d = fusionarDatos(datosIniciales(), { ...datosIniciales(), ...limpiar(x) });
  for (const o of [x, x.comida, x.medidas, x.ajustes, d, d.comida, d.medidas, d.ajustes ?? {}]) {
    assert.equal(Object.getPrototypeOf(o), Object.prototype);
    assert.equal(o.intruso, undefined);
  }
  assert.deepEqual(x.comida, { '2026-01-01': [] }, 'lo demás se conserva');
  assert.equal({}.intruso, undefined);
});

test('una copia con fechas de cambio futuras no manda para siempre sobre lo que se cambie después', () => {
  const x = leerCopia(JSON.stringify({ ...datosIniciales(), descanso: 30, ajustes: { sync: { v: 2, mod: { descanso: 9e15, voz: AHORA - 5 }, borrados: { 'sesiones:s1': 1e300 } } } }), AHORA);
  assert.deepEqual(x.ajustes.sync, { v: 2, mod: { descanso: AHORA, voz: AHORA - 5 }, borrados: { 'sesiones:s1': AHORA } });
  const cambiado = registrarCambios(x, { ...x, descanso: 120 }, AHORA + 1000);
  assert.equal(fusionarDatos(x, cambiado).descanso, 120);
});

test('en la hoja de cálculo un nombre nunca se abre como fórmula', () => {
  assert.equal(
    textoCSV([['fecha', 'nombre'], ['2026-01-01', '=HYPERLINK("http://x";"y")'], ['1', '+1'], ['2', '-2+3'], ['3', '@SUM(1)'], ['4', ' =1+1'], ['5', 'Press; banca'], ['6', 'Curl "21"'], ['7', 'Remo\ra una mano'], ['8', 'Press - banca']]),
    'fecha;nombre\n2026-01-01;"\'=HYPERLINK(""http://x"";""y"")"\n1;\'+1\n2;\'-2+3\n3;\'@SUM(1)\n4;\' =1+1\n5;"Press; banca"\n6;"Curl ""21"""\n7;"Remo\ra una mano"\n8;Press - banca',
  );
});

test('la copia previa a la beta solo la ve su dueño, y se borra con su cuenta', async () => {
  const PREVIA = 'mi-gym:v1:copia-pre-beta';
  const poner = async (d) => { await AsyncStorage.removeItem(`${PREVIA}:dueno`); await AsyncStorage.setItem(PREVIA, typeof d === 'string' ? d : JSON.stringify(d)); };
  const mia = { ...datosIniciales(), ...demo };
  const ajena = { ...datosIniciales() }; // sus rutinas tienen otros identificadores

  await poner(demo);
  assert.ok(await copiaPreBeta(), 'mientras no entre nadie, la ve quien usa el dispositivo');
  await anotarDuenoPrevia('ana', mia, false);
  assert.ok(await copiaPreBeta('ana'));
  assert.equal(await copiaPreBeta('beto'), null);
  assert.equal(await copiaPreBeta(), null);
  await anotarDuenoPrevia('beto', ajena, true);
  assert.ok(await copiaPreBeta('ana'), 'el dueño no cambia cuando entra otra persona');
  await olvidarCopiaPreBeta('beto');
  assert.ok(await copiaPreBeta('ana'), 'borrar la cuenta de otra persona no la toca');
  await olvidarCopiaPreBeta('ana');
  assert.equal(await AsyncStorage.getItem(PREVIA), null);

  await poner(demo);
  await anotarDuenoPrevia('beto', ajena, true);
  assert.equal(await copiaPreBeta('beto'), null, 'no comparten nada: no es suya');
  for (const [yaEra, ve] of [[true, true], [false, false]]) {
    await poner({ ...datosIniciales(), rutinas: [], sesiones: [], agua: { '2026-01-01': 3 } });
    await anotarDuenoPrevia('ana', mia, yaEra);
    assert.equal(!!(await copiaPreBeta('ana')), ve, 'sin entrenos ni rutinas decide de quién era el dispositivo');
  }
  await poner('{roto');
  await anotarDuenoPrevia('ana', mia, true);
  assert.equal(await copiaPreBeta('ana'), null);
});
