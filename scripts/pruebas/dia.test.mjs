// Pruebas de la mancuerna del día (Coach): lo que llena cada disco sale solo de lo apuntado hoy.
//   node --import ./scripts/pruebas/registrar.mjs --test scripts/pruebas/dia.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { claveDia, datosIniciales } from '../../src/datos.ts';
import { metaAgua, resumenDia } from '../../src/dia.ts';
import { diaHoy, inicioSemana, nutricion } from '../../src/reglas.ts';

const hoy = diaHoy();
const rutina = (nombre, dia, series = [3, 3]) => ({ id: nombre, nombre, dia, deCoach: true, ejercicios: series.map((n, i) => ({ id: `e${i}`, nombre: `Ejercicio ${i}`, series: n, reps: 8 })) });
const sesion = (rutinaNombre, series, extra = {}) => ({ id: 's', rutinaNombre, fecha: Date.now(), minutos: 40, ejercicios: [{ nombre: 'Ejercicio 0', series: Array.from({ length: series }, () => ({ peso: 50, reps: 8 })) }], ...extra });
const perfil = { objetivo: 'musculo', dias: 4, nivel: 'intermedio', equipo: 'gym', enfasis: [], sexo: 'h', edad: 30, altura: 178, peso: 80 };
const con = (x) => ({ ...datosIniciales(), rutinas: [rutina('Torso A', hoy)], sesiones: [], comida: {}, agua: {}, ...x });

test('sin apuntar nada, los tres discos están fríos', () => {
  const r = resumenDia(con({ perfil }));
  assert.deepEqual([r.entreno.hecho, r.entreno.meta, r.entreno.fraccion, r.entreno.descanso], [0, 6, 0, false]);
  assert.deepEqual([r.proteina.fraccion, r.agua.fraccion, r.forjado], [0, 0, false]);
});

test('el entreno se llena con las series hechas hoy, no por haberlo empezado', () => {
  const r = resumenDia(con({ perfil, sesiones: [sesion('Torso A', 3)] }));
  assert.deepEqual([r.entreno.hecho, r.entreno.meta, r.entreno.fraccion], [3, 6, 0.5]);
});

test('hacer series de más no pasa del cien por cien', () => assert.equal(resumenDia(con({ perfil, sesiones: [sesion('Torso A', 9)] })).entreno.fraccion, 1));

test('un día ligero cuenta entero: las series de menos son a propósito', () => {
  const r = resumenDia(con({ perfil, sesiones: [sesion('Torso A', 4, { descarga: true })] }));
  assert.deepEqual([r.entreno.hecho, r.entreno.meta, r.entreno.fraccion], [4, null, 1]);
});

test('día de descanso: ese disco no pide nada; si entrenas igualmente, cuenta', () => {
  const plan = [rutina('Torso A', (hoy + 1) % 7)];
  const libre = resumenDia(con({ perfil, rutinas: plan }));
  assert.deepEqual([libre.entreno.descanso, libre.entreno.fraccion, libre.entreno.meta], [true, 0, null]);
  const extra = resumenDia(con({ perfil, rutinas: plan, sesiones: [sesion('Mi rutina', 5)] }));
  assert.deepEqual([extra.entreno.descanso, extra.entreno.hecho, extra.entreno.fraccion], [false, 5, 1]);
});

test('si el de hoy ya se hizo otro día de la semana, hoy se descansa', { skip: hoy === 0 && 'los lunes no hay un día anterior en la semana' }, () => {
  const r = resumenDia(con({ perfil, sesiones: [sesion('Torso A', 6, { fecha: inicioSemana() + 3600000 })] }));
  assert.equal(r.entreno.descanso, true);
});

test('proteína y agua: lo de hoy contra las metas de siempre; lo de ayer no cuenta', () => {
  const meta = nutricion(perfil).proteina;
  const ayer = claveDia(Date.now() - 36 * 3600000);
  const r = resumenDia(con({ perfil, comida: { [claveDia()]: [{ id: 'a', nombre: 'Pollo', proteina: meta / 2, kcal: 300 }], [ayer]: [{ id: 'b', nombre: 'Pavo', proteina: 90, kcal: 300 }] }, agua: { [claveDia()]: 700, [ayer]: 2000 } }));
  assert.deepEqual([r.proteina.meta, r.proteina.fraccion], [meta, 0.5]);
  assert.deepEqual([r.agua.hecho, r.agua.meta, r.agua.fraccion], [700, 2800, 0.25]);
});

test('el día está forjado solo con las tres metas cumplidas', () => {
  const todo = { perfil, comida: { [claveDia()]: [{ id: 'a', nombre: 'Pollo', proteina: 400, kcal: 900 }] }, agua: { [claveDia()]: 4000 } };
  assert.equal(resumenDia(con(todo)).forjado, false);
  assert.equal(resumenDia(con({ ...todo, sesiones: [sesion('Torso A', 6)] })).forjado, true);
  assert.equal(resumenDia(con({ ...todo, rutinas: [rutina('Torso A', (hoy + 1) % 7)] })).forjado, true);
});

test('sin perfil no se inventa una meta de proteína', () => {
  const r = resumenDia(con({ perfil: null }));
  assert.deepEqual([r.proteina.meta, r.proteina.fraccion, metaAgua(con({ perfil: null }))], [null, 0, 2000]);
});
