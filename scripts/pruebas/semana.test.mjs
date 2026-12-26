// Pruebas de «Hoy» (la portada de Coach): qué toca, qué queda pendiente y cuánto dura de verdad cada entreno.
//   node --import ./scripts/pruebas/registrar.mjs --test scripts/pruebas/semana.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { datosIniciales } from '../../src/datos.ts';
import { inicioSemana, sumarDias } from '../../src/reglas.ts';
import { esDeRutina, hechaEstaSemana, minutosHabituales, queToca } from '../../src/semana.ts';

const rutina = (nombre, dia) => ({ id: nombre, nombre, dia, deCoach: true, ejercicios: [{ id: 'e', nombre: 'Sentadilla', series: 3, reps: 8 }] });
const plan = [rutina('Torso A', 0), rutina('Pierna A', 1), rutina('Torso B', 3)];
const dia = (n, hora = 12) => { const d = new Date(sumarDias(inicioSemana(), n)); d.setHours(hora); return d.getTime(); };
const sesion = (rutinaNombre, fecha, minutos = 50) => ({ id: `${rutinaNombre}-${fecha}`, rutinaNombre, fecha, minutos, ejercicios: [{ nombre: 'Sentadilla', series: [{ peso: 50, reps: 8 }] }] });
const con = (sesiones, rutinas = plan) => ({ ...datosIniciales(), rutinas, sesiones });

test('día de entreno sin hacer: toca la rutina de hoy', () => {
  const r = queToca(con([]), 0);
  assert.equal(r.deHoy.nombre, 'Torso A');
  assert.equal(r.hecha, false);
  assert.equal(r.siguiente.nombre, 'Pierna A');
  assert.equal(r.atrasada, null);
});

test('hecho el de hoy: se propone el siguiente que falta', () => {
  const r = queToca(con([sesion('Torso A', dia(0))]), 0);
  assert.equal(r.hecha, true);
  assert.equal(r.siguiente.nombre, 'Pierna A');
});

test('día de descanso con uno atrasado: se ofrece recuperarlo', () => {
  const r = queToca(con([sesion('Torso A', dia(0))]), 2);
  assert.equal(r.deHoy, null);
  assert.equal(r.atrasada.nombre, 'Pierna A');
  assert.equal(r.siguiente.nombre, 'Torso B');
});

test('semana completa: lo siguiente es el primero de la próxima', () => {
  const r = queToca(con(plan.map((x) => sesion(x.nombre, dia(x.dia)))), 6);
  assert.equal(r.atrasada, null);
  assert.equal(r.siguiente.nombre, 'Torso A');
});

test('los entrenos de la semana pasada no cuentan para esta', () => {
  const d = con([sesion('Torso A', dia(-7))]);
  assert.equal(hechaEstaSemana(d, plan[0]), false);
  assert.equal(queToca(d, 0).hecha, false);
});

test('la versión adaptada cuenta como hecha; otra rutina que empieza igual, no', () => {
  assert.equal(esDeRutina('Torso A (en casa)', 'Torso A'), true);
  assert.equal(esDeRutina('Torso A2', 'Torso A'), false);
  assert.equal(esDeRutina('Torso Avanzado', 'Torso A'), false);
});

test('duración: media de las tres últimas veces; sin historial no se inventa', () => {
  const d = con([sesion('Torso A', dia(0), 60), sesion('Torso A', dia(-7), 50), sesion('Torso A (con mancuernas)', dia(-14), 40), sesion('Torso A', dia(-21), 200), sesion('Pierna A', dia(1), 90)]);
  assert.equal(minutosHabituales(d, plan[0]), 50);
  assert.equal(minutosHabituales(con([]), plan[0]), null);
});

test('sin plan del coach no hay nada que proponer (ni falla)', () => {
  assert.deepEqual(queToca(con([], [{ ...plan[0], deCoach: false }]), 0), { plan: [], deHoy: null, hecha: false, siguiente: null, atrasada: null });
});
