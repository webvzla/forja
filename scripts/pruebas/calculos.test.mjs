// Pruebas de las cifras que se enseñan: calorías del día, revisión semanal, racha, estancados, mapa muscular y «hoy no tengo gym».
//   node --import ./scripts/pruebas/registrar.mjs --test scripts/pruebas/calculos.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { atributos } from '../../src/atributos.ts';
import { medallas, metaDia, musculosSemana, textoMetaDia } from '../../src/calculos.ts';
import { claveDia, datosIniciales, iniciarActivo } from '../../src/datos.ts';
import { adaptarRutina, ajustarPlan, alternativas, generarPlan, inicioSemana, nutricion, patronDe, revisar } from '../../src/reglas.ts';
import { calcularXp, lunesDeSemana } from '../../src/xp.ts';

const DIA = 86400000;
const P = (x = {}) => ({
  sexo: 'h', edad: 30, altura: 178, peso: 80, objetivo: 'musculo', objetivo2: null, dias: 4, diasSemana: [0, 1, 3, 4], descargaHasta: null,
  nivel: 'intermedio', dificultad: 'intermedio', dificultadConfirmada: true, equipo: 'gym', enfasis: [], ajusteKcal: 0, ultimaRevision: null, ...x,
});
const SEMANAS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] };
const con = (perfil, x = {}) => ({ ...datosIniciales(), perfil, rutinas: generarPlan(perfil), ...x });

test('calorías del día: nunca por debajo del mínimo y la media de la semana es la anunciada', () => {
  for (const sexo of ['h', 'm'])
    for (const [edad, altura, peso] of [[30, 178, 80], [55, 150, 45], [45, 158, 52], [25, 165, 60], [20, 190, 100], [16, 170, 60]])
      for (const objetivo of ['grasa', 'musculo', 'fuerza', 'mantener'])
        for (const dias of [2, 3, 4, 5, 6]) {
          const p = P({ sexo, edad, altura, peso, objetivo, dias, diasSemana: SEMANAS[dias] });
          const n = nutricion(p);
          const semana = Array.from({ length: 7 }, (_, k) => metaDia(con(p), lunesDeSemana(1) + k * DIA + DIA / 2));
          const caso = `${sexo} ${edad} años ${peso} kg ${objetivo} ${dias} días: ${semana.map((x) => x.kcal).join(' ')} (media ${n.kcal})`;
          assert.ok(semana.every((x) => x.kcal >= (sexo === 'h' ? 1500 : 1200)), caso);
          assert.ok(Math.abs(semana.reduce((a, x) => a + x.kcal, 0) / 7 - n.kcal) <= 25, caso);
          assert.ok(semana.every((x) => x.kcal === n.kcal + x.delta && x.proteina === n.proteina), caso);
          for (const x of semana) assert.ok(x.tipo === 'descanso' ? x.delta <= 0 : x.delta >= 0, caso);
        }
});

test('calorías del día: con margen de sobra siguen siendo +150 y +250, y sin margen el texto no promete un cambio', () => {
  const d = con(P());
  const [torso, pierna, descanso] = [0, 1, 2].map((k) => metaDia(d, lunesDeSemana(1) + k * DIA + DIA / 2));
  assert.deepEqual([torso.delta, pierna.delta], [150, 250]);
  assert.match(textoMetaDia(torso), /150 kcal más/);
  assert.match(textoMetaDia(descanso), new RegExp(`${-descanso.delta} kcal menos`));
  const justo = P({ sexo: 'm', edad: 55, altura: 150, peso: 45, dias: 3, diasSemana: SEMANAS[3], objetivo: 'grasa' });
  assert.equal(nutricion(justo).kcal, 1200);
  for (const k of [0, 1]) {
    const m = metaDia(con(justo), lunesDeSemana(1) + k * DIA + DIA / 2);
    assert.equal(m.delta, 0);
    assert.doesNotMatch(textoMetaDia(m), /\b0 kcal|kcal m[áe]/);
  }
  const sinPlan = metaDia({ ...con(P()), rutinas: [] });
  assert.ok(sinPlan.kcal >= 1500 && sinPlan.tipo === 'descanso');
});

test('revisión semanal: solo anuncia las calorías que de verdad cambian', () => {
  const ahora = Date.now();
  const revisa = (perfil, desde, hasta) => {
    const a = ajustarPlan(con(perfil, { pesos: [{ fecha: ahora - 14 * DIA, max: desde }, { fecha: ahora - 1000, max: hasta }] }));
    return { texto: a.cambios.join(' / '), kcal: nutricion(a.perfil).kcal - nutricion(perfil).kcal, ajuste: a.perfil.ajusteKcal - perfil.ajusteKcal };
  };
  const casos = [
    [P({ objetivo: 'grasa' }), 80, 80], [P({ objetivo: 'grasa' }), 84, 80], [P(), 80, 80], [P({ objetivo2: 'grasa' }), 80, 81], [P({ objetivo: 'grasa', ajusteKcal: -300 }), 80, 80],
    [P({ ajusteKcal: 300 }), 80, 80], [P({ edad: 16, objetivo: 'grasa' }), 80, 80], [P({ edad: 16, objetivo: 'grasa' }), 84, 80], [P({ altura: 190, peso: 60, objetivo: 'grasa' }), 60, 60],
    [P({ sexo: 'm', edad: 55, altura: 150, peso: 45, dias: 3, diasSemana: SEMANAS[3], objetivo: 'grasa' }), 45, 45], [P({ sexo: 'm', edad: 45, altura: 155, peso: 49, dias: 3, diasSemana: SEMANAS[3], objetivo: 'grasa' }), 49, 49],
  ];
  for (const [p, desde, hasta] of casos) {
    const r = revisa(p, desde, hasta);
    const m = r.texto.match(/(\d+) kcal (más|menos)/);
    assert.equal(m ? Number(m[1]) * (m[2] === 'más' ? 1 : -1) : 0, r.kcal, r.texto);
    if (!r.kcal) assert.equal(r.ajuste, 0, 'si no cambia nada, tampoco se acumula por detrás');
  }
  assert.deepEqual([revisa(casos[0][0], 80, 80).kcal, revisa(casos[1][0], 84, 80).kcal, revisa(casos[2][0], 80, 80).kcal], [-100, 100, 100], 'los ajustes normales siguen igual');
  assert.match(revisa(casos[4][0], 80, 80).texto, /Tu peso no baja/);
  assert.doesNotMatch(revisa(casos[6][0], 80, 80).texto, /kcal|calor|no baja/i, 'a un menor no se le habla de comer menos');
});

test('la racha no desaparece al empezar la semana, pero la semana en curso no da puntos de racha hasta cumplirla', () => {
  const p = P({ dias: 3, diasSemana: SEMANAS[3] });
  const sesiones = [];
  for (let w = 1; w <= 6; w++) for (const k of [0, 2, 4]) sesiones.push({ id: `${w}-${k}`, rutinaNombre: 'x', fecha: lunesDeSemana(w) + k * DIA + DIA / 2, minutos: 50, ejercicios: [{ nombre: 'Press de banca', series: [{ peso: 50, reps: 8 }] }] });
  const d = con(p, { sesiones: sesiones.sort((a, b) => b.fecha - a.fecha) });
  const x = calcularXp(d);
  assert.equal(x.racha, 6);
  assert.match(atributos(d, x)[0].detalle, /racha de 6 semanas/);
  assert.equal(x.semanaActual, 0);
  assert.equal(calcularXp({ ...d, sesiones: d.sesiones.filter((s) => !s.id.startsWith('1-')) }).racha, 0, 'una semana cerrada sin cumplir sí la corta');
});

test('añadir lastre a las dominadas no es estancarse', () => {
  const mk = (id, dias, peso, reps) => ({ id, rutinaNombre: 'T', fecha: Date.now() - dias * DIA, minutos: 40, ejercicios: [{ nombre: 'Dominadas', series: [{ peso, reps }] }] });
  const d = con(P(), { rutinas: [{ id: 'r', nombre: 'T', deCoach: true, dia: 0, ejercicios: [{ id: 'e', nombre: 'Dominadas', series: 4, reps: 8, repsMax: 12 }] }] });
  assert.deepEqual(revisar({ ...d, sesiones: [mk('c', 1, 5, 6), mk('b', 4, 0, 11), mk('a', 8, 0, 11)] }).estancados, []);
  assert.deepEqual(revisar({ ...d, sesiones: [mk('c', 1, 5, 6), mk('b', 4, 5, 6), mk('a', 8, 5, 6)] }).estancados, ['Dominadas']);
});

test('los ejercicios de las rutinas de ejemplo cuentan en el mapa muscular y no cambian los planes', () => {
  const ejemplos = datosIniciales().rutinas;
  for (const e of ejemplos.flatMap((r) => r.ejercicios)) assert.ok(patronDe(e.nombre), e.nombre);
  const hecha = (r) => ({ id: r.id, rutinaNombre: r.nombre, fecha: Date.now(), minutos: 40, ejercicios: r.ejercicios.map((e) => ({ nombre: e.nombre, series: Array.from({ length: e.series }, () => ({ peso: 20, reps: 10 })) })) });
  const m = musculosSemana({ ...datosIniciales(), sesiones: ejemplos.map(hecha) });
  assert.ok(m.biceps >= 3 && m.triceps >= 3);
  const usados = [2, 3, 4, 5, 6].flatMap((dias) => ['gym', 'mancuernas', 'casa'].flatMap((equipo) => generarPlan(P({ dias, diasSemana: SEMANAS[dias], equipo, enfasis: ['brazos'] })))).flatMap((r) => r.ejercicios.map((e) => e.nombre));
  assert.ok(!usados.includes('Extensión de tríceps') && !usados.includes('Curl de bíceps'), 'el coach sigue eligiendo ejercicios concretos');
  assert.ok(alternativas('Curl de bíceps', P()).length > 0 && !alternativas('Curl con barra', P()).includes('Curl de bíceps'));
});

test('«hoy no tengo gym»: nunca un entreno sin ejercicios', () => {
  const r = { id: 'x', nombre: 'Torso A', ejercicios: [{ id: '1', nombre: 'Press banca smith', series: 4, reps: 8 }, { id: '2', nombre: 'Remo gironda', series: 4, reps: 8 }] };
  for (const equipo of ['casa', 'mancuernas']) {
    const a = adaptarRutina(r, equipo);
    assert.ok(a.ejercicios.length >= 4, `${equipo}: ${a.ejercicios.length} ejercicios`);
    assert.equal(new Set(a.ejercicios.map((e) => e.nombre)).size, a.ejercicios.length, 'sin repetir');
    for (const e of a.ejercicios) assert.ok(patronDe(e.nombre) && e.series >= 1 && e.reps >= 1);
    assert.ok(iniciarActivo(a, []).ejercicios.every((e) => e.series.length > 0));
  }
  const normal = adaptarRutina(generarPlan(P())[0], 'casa');
  assert.ok(normal.ejercicios.length >= 4 && normal.ejercicios[0].nombre === 'Flexiones', 'las rutinas conocidas se adaptan como siempre');
});

test('medallas y semanas: siguen contando igual en semanas normales', () => {
  const lunes = inicioSemana();
  const sesiones = [1, 2, 3, 4].flatMap((w) => [0, 1, 3, 4].map((k) => ({ id: `${w}${k}`, rutinaNombre: 'x', fecha: lunesDeSemana(w) + k * DIA + DIA / 2, minutos: 40, ejercicios: [] })));
  assert.equal(medallas(con(P(), { sesiones })).find((m) => m.id === 's4').hecho, true);
  assert.ok(claveDia(lunes));
});
