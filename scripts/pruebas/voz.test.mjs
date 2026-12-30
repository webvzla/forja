// La voz grabada del coach: que no falte ninguna pieza de lo que FORJA puede decir y que la grabación se una bien.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { ejercicios } from '../voz/ejercicios.mjs';
import { EJERCICIOS } from '../../src/biblioteca.ts';
import { ARCHIVO_VOZ, PIEZAS } from '../../src/vozPiezas.ts';
import { FRASE_ACTIVADA, FRASE_TODO, aWav, claveVoz, fraseFin, fraseHecha, piezasKilos, piezasNumero, pitidos, unirPiezas } from '../../src/voz.ts';

const estan = (piezas, que) => { assert.ok(piezas.length, `${que}: sin piezas`); for (const p of piezas) assert.ok(PIEZAS[p], `${que}: falta grabar «${p}» (scripts/voz/generar.py)`); };

test('todos los ejercicios que propone FORJA tienen su nombre grabado', () => {
  assert.ok(ejercicios.length >= 48);
  for (const x of ejercicios) estan([`e:${x.clave}`], x.nombre);
  for (const n of Object.keys(EJERCICIOS)) estan([`e:${claveVoz(n)}`], `${n} (Academy)`);
});

test('hay grabación para cualquier peso, número de serie, repeticiones y descanso', () => {
  for (let kg = 0.25; kg <= 400; kg += 0.25) estan(piezasKilos(kg), `${kg} kg`);
  for (const kg of [0.05, 7.1, 22.05, 61.3, 101.21, 999.99]) estan(piezasKilos(kg), `${kg} kg`);
  for (let n = 1; n <= 999; n++) for (const f of ['n', 'u', 'f']) estan(piezasNumero(n, f), `${n} ${f}`);
  for (let s = 5; s <= 900; s += 5) estan(fraseHecha(s).piezas, `descanso de ${s} s`);
  for (let r = 1; r <= 120; r++) for (const serie of [1, 12, 13]) estan(fraseFin({ nombre: 'Prensa', serie, kg: 80, reps: String(r) }).piezas, `${r} reps`);
  estan([...FRASE_ACTIVADA.piezas, ...FRASE_TODO.piezas, ...fraseFin(null).piezas], 'frases');
});

test('dice los números como se dicen', () => {
  assert.deepEqual(piezasKilos(1), ['k1']);
  assert.deepEqual(piezasKilos(80), ['k80']);
  assert.deepEqual(piezasKilos(100), ['k100']);
  assert.deepEqual(piezasKilos(101), ['c1', 'n1', 'kilos']); // ciento un kilos
  assert.deepEqual(piezasKilos(120), ['c1', 'k20']); // ciento veinte kilos
  assert.deepEqual(piezasKilos(200), ['c2', 'kilos']);
  assert.deepEqual(piezasKilos(72.5), ['n72', 'd5']);
  assert.deepEqual(piezasKilos(21.5), ['u21', 'd5']); // veintiuno coma cinco kilos
  assert.deepEqual(piezasKilos(100.25), ['cien', 'd25']);
  assert.deepEqual(piezasKilos(7.05), ['n7', 'coma', 'cero', 'n5', 'kilos']);
  assert.deepEqual(piezasKilos(7.1), ['n7', 'coma', 'n1', 'kilos']);
  assert.deepEqual(piezasKilos(0), []);
  assert.deepEqual(fraseHecha(60).piezas, ['hecha', 'minuto']);
  assert.deepEqual(fraseHecha(120).piezas, ['hecha', 'm2']);
  assert.deepEqual(fraseHecha(90).piezas, ['hecha', 'sg90']);
  assert.deepEqual(fraseHecha(50).piezas, ['hecha', 'n50', 'segundos']);
});

test('el final del descanso dice ejercicio, serie, kilos y repeticiones; de un ejercicio propio, que toca el siguiente', () => {
  const f = fraseFin({ nombre: ' prensa ', serie: 2, kg: 72.5, reps: '6' });
  assert.deepEqual([f.piezas, f.pitido], [['fin', 'e:prensa', 's2', 'n72', 'd5', 'r6'], true]);
  assert.equal(f.texto, 'Fin del descanso.  prensa , serie 2, 72 coma 5 kilos, 6 repeticiones.');
  assert.deepEqual(fraseFin({ nombre: 'Mi máquina rara', serie: 1, kg: 0, reps: '10' }).piezas, ['fin', 'siguiente', 's1', 'r10']);
});

test('las piezas no se pisan y la grabación dura lo que dicen', () => {
  let antes = 0;
  for (const [k, [a, b]] of Object.entries(PIEZAS)) { assert.ok(a - antes >= 0.25 && b - a > 0.15 && b - a < 6, k); antes = b; }
  const kb = statSync(new URL(`../../public/${ARCHIVO_VOZ}`, import.meta.url)).size / 1024;
  assert.ok(Math.abs(kb - (antes * 24) / 8 * (1000 / 1024)) < kb * 0.05, `${kb} KB para ${antes} s`);
  assert.ok(kb < 1600, `la voz pesa ${kb} KB`);
});

test('une las piezas en un solo WAV correcto, con el pitido delante', () => {
  const hz = 16000;
  const fin = Math.max(...Object.values(PIEZAS).map((x) => x[1])) + 1;
  const s = { muestras: new Int16Array(Math.ceil(fin * hz)).fill(1000), hz };
  const dura = (p) => PIEZAS[p][1] - PIEZAS[p][0] + 0.12;
  const x = unirPiezas(s, ['fin', 'e:prensa', 'no-existe'], true);
  assert.ok(Math.abs(x.length / hz - (0.8 + dura('fin') + dura('e:prensa'))) < 0.01);
  assert.ok(Math.max(...pitidos(hz)) > 12000);
  const v = new DataView(aWav(x, hz));
  assert.deepEqual([v.getUint32(0), v.getUint32(8), v.getUint32(24, true), v.getUint16(34, true), v.getUint32(40, true), v.byteLength], [0x52494646, 0x57415645, hz, 16, x.length * 2, 44 + x.length * 2]);
  assert.equal(v.getInt16(v.byteLength - 2, true), 1000);
});
