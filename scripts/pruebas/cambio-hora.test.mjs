// Semanas y días alrededor del cambio de hora en España (una semana de 167 o 169 horas).
//   node --import ./scripts/pruebas/registrar.mjs --test scripts/pruebas/cambio-hora.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { medallas } from '../../src/calculos.ts';
import { misSemanas } from '../../src/competicion.ts';
import { claveDia, datosIniciales } from '../../src/datos.ts';
import { generarPlan, nutricion, sumarDias } from '../../src/reglas.ts';

process.env.TZ = 'Europe/Madrid';
const perfil = { sexo: 'h', edad: 30, altura: 178, peso: 80, objetivo: 'musculo', objetivo2: null, dias: 3, diasSemana: [0, 2, 4], nivel: 'intermedio', equipo: 'gym', enfasis: [], ajusteKcal: 0, ultimaRevision: null };
const base = (x) => ({ ...datosIniciales(), perfil, rutinas: generarPlan(perfil), ...x });
const ses = (id, ...f) => ({ id, rutinaNombre: 'x', fecha: new Date(...f).getTime(), minutos: 30, ejercicios: [] });
const en = (fecha, f) => { const real = Date.now; Date.now = () => fecha.getTime(); try { return f(); } finally { Date.now = real; } };

test('la zona horaria de la prueba es la de España', () => {
  assert.notEqual(new Date(2027, 2, 27).getTimezoneOffset(), new Date(2027, 2, 29).getTimezoneOffset());
});

test('primavera: los 7 días de proteína de la semana del cambio cuentan, y el domingo anterior no se cuela', () => {
  const meta = nutricion(perfil).proteina;
  const comida = Object.fromEntries(Array.from({ length: 7 }, (_, k) => [`2027-03-${22 + k}`, [{ id: `c${k}`, nombre: 'x', proteina: meta, kcal: 1 }]]));
  const d = base({ comida, sesiones: [ses('dom', 2027, 2, 21, 23, 30)] });
  const [antes, cambio, actual] = en(new Date(2027, 2, 29, 10), () => misSemanas(d, 3));
  assert.deepEqual([antes.protDias, cambio.protDias, actual.protDias], [0, 7, 0]);
  assert.deepEqual([antes.entrenos, cambio.entrenos, actual.entrenos], [1, 0, 0]);
});

test('otoño: un entreno del lunes de madrugada cuenta en su semana', () => {
  const r = en(new Date(2026, 9, 26, 10), () => misSemanas(base({ sesiones: [ses('lun', 2026, 9, 19, 0, 30)] }), 3));
  assert.deepEqual(r.map((s) => s.entrenos), [0, 1, 0]);
});

test('la medalla de semana completa respeta el cambio de hora', () => {
  const sesiones = [ses('a', 2026, 9, 19, 0, 30), ses('b', 2026, 9, 21, 12), ses('c', 2026, 9, 25, 23, 30)];
  assert.equal(en(new Date(2026, 9, 28, 10), () => medallas(base({ sesiones })).find((m) => m.id === 's1').hecho), true);
  const mezcla = [ses('a', 2027, 2, 21, 23, 30), ses('b', 2027, 2, 23, 12), ses('c', 2027, 2, 25, 12)];
  assert.equal(en(new Date(2027, 2, 29, 10), () => medallas(base({ sesiones: mezcla })).find((m) => m.id === 's1').hecho), false, 'el domingo es de la semana anterior');
});

test('sumarDias avanza días de calendario', () => {
  assert.equal(claveDia(sumarDias(new Date(2027, 2, 29, 0, 30).getTime(), -1)), '2027-03-28');
  assert.equal(claveDia(sumarDias(new Date(2026, 9, 26, 0, 0).getTime(), -7)), '2026-10-19');
});
