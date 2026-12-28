// Precisión de los cálculos: cada cifra se vuelve a calcular aquí a partir de la fórmula o de la fuente publicada, sin usar el código
// de la app, y se compara en muchos perfiles y fechas.
//   node --import ./scripts/pruebas/registrar.mjs --test scripts/pruebas/precision.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { baseDeDatos, como } from '../../supabase/pruebas/sql.test.mjs';
import { INGREDIENTES, cocinarReceta, generarReceta } from '../../src/alimentos.ts';
import { discosPorLado, metaDia } from '../../src/calculos.ts';
import { misSemanas, puntosSemana } from '../../src/competicion.ts';
import { aCantidad, aNumero, cerrarActivo, claveDia, datosIniciales } from '../../src/datos.ts';
import { fusionarDatos } from '../../src/fusion.ts';
import { generarPlan, inicioSemana, nutricion, pesoSugerido, referenciaSerie, revisar, sumarDias } from '../../src/reglas.ts';
import { calcularXp, lunesDeSemana, nivelDeXp } from '../../src/xp.ts';

process.env.TZ = 'Europe/Madrid';
const DIA = 86400000;
const en = (t, f) => { const real = Date.now; Date.now = () => t; try { return f(); } finally { Date.now = real; } };
const enZona = (tz, f) => { const antes = process.env.TZ; process.env.TZ = tz; try { return f(); } finally { process.env.TZ = antes; } };
const sorteo = (semilla) => () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648); // siempre los mismos casos
const DIAS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
const base = { sexo: 'h', edad: 30, altura: 178, peso: 80, objetivo: 'musculo', objetivo2: null, dias: 4, diasSemana: DIAS[4], nivel: 'intermedio', dificultad: 'intermedio', equipo: 'gym', enfasis: [], ajusteKcal: 0, ultimaRevision: null };
const ses = (id, fecha, ejercicios = [], mas = {}) => ({ id, rutinaNombre: 'x', fecha, minutos: 50, ejercicios, ...mas });

// ---------- Calorías y proteína ----------
// Mifflin MD y otros, Am J Clin Nutr 1990;51(2):241-7: 10·kg + 6,25·cm − 5·años, + 5 (hombres) o − 161 (mujeres).
function oraculo(p) {
  const reposo = (10000 * p.peso + 6250 * p.altura - 5000 * p.edad + (p.sexo === 'h' ? 5000 : -161000)) / 1000;
  const actividad = p.dias <= 3 ? 1.375 : p.dias <= 5 ? 1.55 : 1.725;
  const meta = [...new Set([p.objetivo, p.objetivo2].filter(Boolean))].sort().join('+');
  const [cambio, porKilo] = {
    grasa: [-20, 2], musculo: [10, 1.8], fuerza: [5, 1.8], mantener: [0, 1.6], 'grasa+musculo': [-10, 2.2], 'fuerza+grasa': [-15, 2],
    'fuerza+musculo': [10, 1.8], 'mantener+musculo': [0, 1.8], 'fuerza+mantener': [0, 1.8],
  }[meta];
  const m2 = (p.altura / 100) ** 2;
  const sinDeficit = cambio < 0 && (p.edad < 18 || p.peso / m2 < 18.5);
  const exacta = reposo * actividad * (1 + (sinDeficit ? 0 : cambio) / 100) + (sinDeficit ? 0 : p.ajusteKcal);
  const minimo = p.sexo === 'h' ? 1500 : 1200;
  return { kcal: Math.max(minimo, Math.floor(exacta / 50 + 0.5) * 50), proteina: Math.floor(Math.min(p.peso, 27 * m2) * porKilo + 0.5), minimo };
}

test('calorías y proteína: un caso hecho a mano', () => {
  // 10·80 + 6,25·178 − 5·30 + 5 = 1767,5 · 1,55 = 2739,6 · 1,10 = 3013,6 → 3000 kcal; 80 · 1,8 = 144 g
  const n = nutricion(base);
  assert.deepEqual([n.kcal, n.proteina], [3000, 144]);
  // 10·60 + 6,25·165 − 5·30 − 161 = 1320,25 · 1,375 = 1815,3 · 0,80 = 1452,3 → 1450 kcal; 60 · 2 = 120 g
  const m = nutricion({ ...base, sexo: 'm', altura: 165, peso: 60, objetivo: 'grasa', dias: 3 });
  assert.deepEqual([m.kcal, m.proteina], [1450, 120]);
});

test('calorías y proteína: igual que la fórmula publicada, la semana suma lo anunciado y nunca se baja del mínimo', () => {
  const objetivos = [['grasa'], ['musculo'], ['fuerza'], ['mantener'], ['grasa', 'musculo'], ['musculo', 'fuerza'], ['grasa', 'fuerza'], ['mantener', 'musculo'], ['mantener', 'fuerza']];
  const lunes = inicioSemana(new Date(2027, 0, 13).getTime());
  const planes = Object.fromEntries(Object.entries(DIAS).map(([n, diasSemana]) => [n, generarPlan({ ...base, dias: Number(n), diasSemana })]));
  let casos = 0;
  for (const sexo of ['h', 'm']) for (const edad of [14, 17, 18, 40, 80, 100]) for (const altura of [120, 160, 178, 230]) for (const peso of [30, 55, 78.5, 120, 250])
    for (const [objetivo, objetivo2 = null] of objetivos) for (const dias of [2, 3, 4, 5, 6]) for (const ajusteKcal of [-300, 0, 300]) {
      const p = { ...base, sexo, edad, altura, peso, objetivo, objetivo2, dias, diasSemana: DIAS[dias], ajusteKcal };
      const o = oraculo(p), n = nutricion(p), quien = JSON.stringify(p);
      assert.deepEqual([n.kcal, n.proteina], [o.kcal, o.proteina], quien);
      const semana = Array.from({ length: 7 }, (_, k) => metaDia({ sesiones: [], rutinas: planes[dias], perfil: p }, sumarDias(lunes, k) + DIA / 2));
      const media = semana.reduce((a, x) => a + x.kcal, 0) / 7;
      assert.ok(Math.abs(media - n.kcal) <= 25, `media ${media} frente a ${n.kcal}: ${quien}`); // 25 = medio escalón de 50
      assert.ok(semana.every((x) => x.kcal >= o.minimo && x.proteina === o.proteina), quien);
      casos++;
    }
  assert.equal(casos, 32400);
});

// ---------- Días y semanas ----------
// Calendario contado en días enteros, sin hora local: el 1-1-1970 fue jueves.
const num = (a, m, d) => Date.UTC(a, m - 1, d) / DIA;
const civil = (n) => new Date(n * DIA).toISOString().slice(0, 10);
const diaSemana = (n) => (n + 3) % 7; // 0 = lunes
const local = (n, h = 0, min = 0) => { const [a, m, d] = civil(n).split('-').map(Number); return new Date(a, m - 1, d, h, min).getTime(); };

test('días y semanas: cambios de hora, medianoche, fin de año y 29 de febrero, en España y en Caracas', () => {
  const tramos = [[num(2026, 12, 25), num(2027, 1, 8)], [num(2027, 3, 15), num(2027, 4, 6)], [num(2027, 10, 18), num(2027, 11, 9)], [num(2028, 2, 24), num(2028, 3, 7)]];
  const meta = nutricion(base).proteina;
  for (const tz of ['Europe/Madrid', 'America/Caracas']) enZona(tz, () => {
    const comida = {}, sesiones = [], entrenado = new Set();
    for (let k = num(2026, 10, 1); k < num(2028, 3, 20); k++) {
      if (k % 3) comida[civil(k)] = [{ id: `c${k}`, nombre: 'x', proteina: meta, kcal: 1 }];
      if (k % 5 < 2) { entrenado.add(k); sesiones.unshift(ses(`s${k}`, k % 2 ? local(k, 0, 5) : local(k, 23, 55), [{ nombre: 'Press', series: [{ peso: k - 20000, reps: 8 }] }])); }
    }
    for (const [a, b] of tramos) for (let k = a; k < b; k++) {
      for (const [h, min] of [[0, 0], [1, 59], [2, 30], [3, 0], [23, 59]]) {
        const t = local(k, h, min), lunes = k - diaSemana(k);
        assert.equal(claveDia(t), civil(k));
        assert.equal(claveDia(inicioSemana(t)), civil(lunes));
        for (const s of [-28, -7, -1, 1, 7]) assert.equal(claveDia(sumarDias(t, s)), civil(k + s), `${tz} ${civil(k)} ${s}`);
        for (const i of [0, 1, 30]) assert.equal(claveDia(lunesDeSemana(i, t)), civil(lunes - 7 * i));
      }
      const hechas = sesiones.filter((s) => s.fecha <= local(k, 0, 10));
      const d = { ...datosIniciales(), perfil: base, sesiones: hechas, comida }, hechos = new Set(hechas.map((s) => Number(s.id.slice(1))));
      en(local(k, 0, 10), () => misSemanas(d, 6)).forEach((s, j) => {
        const dias = Array.from({ length: 7 }, (_, x) => k - diaSemana(k) - 7 * (5 - j) + x), n = dias.filter((x) => hechos.has(x)).length;
        assert.deepEqual([s.entrenos, s.records, s.protDias], [n, n, dias.filter((x) => x % 3).length], `${tz}, hoy ${civil(k)}, semana del ${civil(dias[0])}`);
      });
    }
  });
});

// ---------- Pesos, series y discos ----------
test('discos: barra más discos de los dos lados (y lo que sobra) es exactamente el peso pedido', () => {
  for (const barra of [20, 15, 10]) for (let gr = barra * 1000; gr <= 400000; gr += 500) {
    const r = discosPorLado(gr / 1000, barra);
    assert.equal(barra * 1000 + 2 * r.lista.reduce((a, x) => a + x * 1000, 0) + 2 * Math.round(r.sobra * 1000), gr);
    assert.ok(r.sobra < 1.25 && (gr % 2500 || r.sobra === 0), `${gr / 1000} kg con barra de ${barra}`);
  }
});

const dos = (peso, reps) => [{ peso, reps }, { peso, reps }];
const activo = (descarga, ejercicios = []) => ({ rutinaNombre: 'x', inicio: Date.now() - 3e6, finDescanso: null, descarga, ejercicios });

test('peso sugerido: sube un solo escalón y solo al llegar al tope; en descarga nunca sube ni se queda en cero', () => {
  for (let peso = 2; peso <= 300; peso += 0.5) for (const [nombre, escalon] of [['Curl con mancuernas', 2.5], ['Prensa', 5]]) for (let reps = 1; reps <= 15; reps++) {
    const hechas = [ses('a', Date.now() - DIA, [{ nombre, series: dos(peso, reps) }])];
    const s = pesoSugerido(hechas, nombre, 8, 12);
    assert.equal(s.peso, reps >= 12 ? peso + escalon : peso, `${nombre} ${peso} × ${reps}`);
    const gris = aNumero(referenciaSerie(activo(true), { nombre, objetivo: 8, repsMax: 12, series: [] }, 0, hechas).peso);
    assert.ok(gris > 0 && gris < peso, `descarga de ${peso}: ${gris}`);
  }
});

test('una serie hecha con el campo vacío guarda lo que se veía en gris', () => {
  const azar = sorteo(5), de = (l) => l[Math.floor(azar() * l.length)];
  const leer = (s) => parseFloat(s.trim().replace(',', '.'));
  for (let c = 0; c < 4000; c++) {
    const nombre = de(['Prensa', 'Curl con mancuernas', 'Dominadas', 'Inventado']);
    const hechas = Array.from({ length: Math.floor(azar() * 4) }, (_, k) => ses(`${k}`, Date.now() - (k + 1) * DIA, [{ nombre: de([nombre, nombre.toUpperCase(), 'Otro']), series: dos(de([0, 1.25, 7.5, 61.25, 100, 33.33]), Math.floor(azar() * 22)) }], { descarga: azar() < 0.2 }));
    const x = { nombre, objetivo: 8, repsMax: de([undefined, 12]), series: Array.from({ length: 5 }, () => ({ peso: de(['', ' ', '20', '62,5']), reps: de(['', '9']), hecha: true })) };
    const a = activo(azar() < 0.3, [x]), prudente = azar() < 0.3;
    const visto = (e, j) => referenciaSerie(a, e, j, hechas, prudente);
    const esperado = x.series.map((s, j) => ({ peso: leer(s.peso.trim() || visto(x, j).peso), reps: leer(s.reps.trim() || visto(x, j).reps) }));
    assert.deepEqual(cerrarActivo(a, visto).ejercicios[0].series, esperado);
  }
});

test('estancado: quien sube repeticiones con el mismo peso, como pide la app, no lo está; quien no mejora en nada, sí', () => {
  const rutinas = [{ id: 'r', nombre: 'Torso A', deCoach: true, dia: 0, ejercicios: [{ id: 'e', nombre: 'Press de banca', series: 4, reps: 8, repsMax: 12 }] }];
  const mira = (marcas) => revisar({ ...datosIniciales(), perfil: base, rutinas, sesiones: marcas.map(([peso, reps], k) => ses(`${k}`, Date.now() - (marcas.length - k) * 3 * DIA, [{ nombre: 'Press de banca', series: dos(peso, reps) }])).reverse() }).estancados;
  let peso = 60, reps = 8; const marcas = [];
  for (let k = 0; k < 16; k++) {
    marcas.push([peso, reps]);
    assert.deepEqual(mira(marcas), [], `sesión ${k + 1}: ${reps} × ${peso} kg`);
    if (reps === 12) { peso += 2.5; reps = 8; } else reps++;
  }
  assert.deepEqual(mira([[60, 9], [60, 9], [60, 9]]), ['Press de banca']);
  assert.deepEqual(mira([[60, 10], [60, 9], [60, 9]]), ['Press de banca']);
  assert.deepEqual(mira([[62.5, 8], [60, 9], [60, 10]]), ['Press de banca'], 'con menos peso que antes no cuenta como mejora');
});

test('números escritos a mano: coma, punto y millares', () => {
  for (const [t, n, q] of [['62,5', 62.5, 62.5], ['62.5', 62.5, 62.5], ['1.500', 1.5, 1500], ['1.500,5', 1500.5, 1500.5], ['0.125', 0.125, 0.125], ['', 0, 0], ['abc', 0, 0], ['-5', 0, 0]])
    assert.deepEqual([aNumero(t), aCantidad(t)], [n, q], `«${t}»`);
});

// ---------- Puntos y XP ----------
// Reglas que se enseñan en la app: 10 por día (hasta 2 más que tu objetivo), 20 por cumplir, 3 por día de proteína, 2 por semana de
// racha (hasta 10), 5 por récord (hasta 3) y 15 por reto (hasta 2).
const puntos = (s) => 10 * Math.min(s.e, s.o + 2) + (s.e >= s.o ? 20 : 0) + 3 * Math.min(7, s.p) + 2 * Math.min(10, s.racha) + 5 * Math.min(3, s.r) + 15 * Math.min(2, s.t);

test('puntos: la regla escrita, la app y la base de datos dan lo mismo en semanas al azar', async () => {
  const db = await baseDeDatos(), azar = sorteo(11), ent = (a, b) => a + Math.floor(azar() * (b - a + 1));
  let comparadas = 0;
  for (let u = 0; u < 15; u++) {
    const id = (await db.query('insert into auth.users (email) values ($1) returning id', [`precision${u}@prueba.test`])).rows[0].id;
    const esperado = {}; let racha = 0;
    for (let i = 9; i >= 0; i--) {
      const lunes = (await db.query(`select (date_trunc('week', current_date)::date - 7 * $1::int)::text d`, [i])).rows[0].d;
      const s = { o: ent(2, 6), e: ent(0, 7), p: ent(0, 7), r: 0, t: 0 };
      await db.query('insert into public.objetivo_semanal values ($1, $2, $3)', [id, lunes, s.o]);
      for (let k = 0; k < s.e; k++) { const x = ent(0, 1); s.r += x; await db.query('insert into public.actividad (user_id, id, dia, minutos, series, records) values ($1, $2, $3::date + $4::int, 40, 10, $5)', [id, `${i}-${k}`, lunes, k, x]); }
      for (let k = 0; k < s.p; k++) await db.query('insert into public.dias_proteina (user_id, dia) values ($1, $2::date + $3::int)', [id, lunes, k]);
      if (i && s.e) for (s.t = 0; s.t < u % 4; s.t++) {
        const reto = (await db.query(`insert into public.retos (creador, nombre, modo, dias, objetivo, meta, inicio) values ($1, 'Reto', 'individual', 7, 'entrenos', 1, $2::date) returning id`, [id, lunes])).rows[0].id;
        await db.query(`insert into public.participantes_reto values ($1, $2, 'aceptado')`, [reto, id]);
      }
      s.racha = racha = s.e >= s.o ? racha + 1 : 0;
      esperado[lunes] = puntos(s);
      assert.equal(puntosSemana({ entrenos: s.e, objetivo: s.o, protDias: s.p, records: s.r, racha, retos: Math.min(2, s.t) }), esperado[lunes], JSON.stringify(s));
    }
    for (const s of (await como(db, id, 'select public.mis_logros() l'))[0].l.semanas) { comparadas++; assert.equal(s.puntos, esperado[s.semana], JSON.stringify(s)); }
  }
  assert.ok(comparadas >= 100, `solo ${comparadas} semanas`);
  await db.close();
});

test('niveles: cada uno empieza en 50·(n − 1)² puntos, ni uno antes', () => {
  for (let n = 2; n <= 60; n++) assert.deepEqual([nivelDeXp(50 * (n - 1) ** 2 - 1), nivelDeXp(50 * (n - 1) ** 2)], [n - 1, n]);
});

const cerrar = (d, t) => en(t, () => { const e = calcularXp(d); return e?.nuevo ? { ...d, ajustes: { ...d.ajustes, xp: e.libro } } : d; });
const vacio = (mas = {}) => ({ ...datosIniciales(), rutinas: [], perfil: base, ...mas });

test('XP: un dispositivo sin poner al día que cierra la semana antes de sincronizar no rompe la racha', () => {
  const dia = (k, h = 19) => new Date(2027, 1, 1 + k, h).getTime(), entrenos = [];
  for (let w = 0; w < 6; w++) for (const k of [0, 1, 3, 4]) entrenos.unshift(ses(`${w}-${k}`, dia(7 * w + k)));
  let movil = vacio();
  for (const s of [...entrenos].reverse()) movil = cerrar({ ...movil, sesiones: [s, ...movil.sesiones] }, s.fecha + 1);
  let tableta = vacio();
  for (const s of entrenos.slice(3).reverse()) tableta = cerrar({ ...tableta, sesiones: [s, ...tableta.sesiones] }, s.fecha + 1); // le faltan los 3 últimos
  const lunes = dia(42, 9);
  tableta = cerrar(tableta, lunes);
  assert.equal(tableta.ajustes.xp.semanas['2027-03-08'][1], 1, 'la tableta la cerró con un solo entreno');
  const solo = en(lunes, () => calcularXp(movil));
  for (const junto of [fusionarDatos(movil, tableta), fusionarDatos(tableta, movil)]) {
    const e = en(lunes, () => calcularXp(cerrar(junto, lunes)));
    assert.deepEqual([e.xp, e.racha, e.libro.semanas['2027-03-08'], e.nuevo], [solo.xp, 6, solo.libro.semanas['2027-03-08'], false]);
  }
});

// Dos dispositivos que se abren, entrenan y sincronizan al azar durante 7 semanas (con el cambio de hora de marzo) contra uno solo.
function dosDispositivos(semilla, red) {
  const azar = sorteo(semilla), meta = 2 + Math.floor(azar() * 4), dia = (k, h) => new Date(2027, 1, 8 + k, h).getTime();
  const perfil = { ...base, dias: meta, diasSemana: DIAS[meta] };
  let nube = vacio({ perfil }), solo = vacio({ perfil });
  const disp = [vacio({ perfil }), vacio({ perfil })];
  const abrir = (i, t, hay) => { disp[i] = cerrar(disp[i], t); if (hay) nube = disp[i] = cerrar(fusionarDatos(nube, disp[i]), t); };
  for (let k = 0; k < 49; k++) {
    if (azar() < 0.25) abrir(Math.floor(azar() * 2), dia(k, 8), azar() < red);
    if (azar() > meta / 6) continue;
    const i = azar() < 0.4 ? 1 : 0, t = dia(k, 9 + Math.floor(azar() * 13)), hay = azar() < red;
    const s = ses(`s${k}`, t, [{ nombre: 'Press', series: dos(40 + Math.floor(azar() * 8) * 2.5, 8) }]);
    abrir(i, t, hay);
    disp[i] = cerrar({ ...disp[i], sesiones: [s, ...disp[i].sesiones] }, t + 1);
    if (hay) abrir(i, t + 1, true);
    solo = cerrar({ ...solo, sesiones: [s, ...solo.sesiones] }, t + 1);
  }
  for (const i of [0, 1, 0]) abrir(i, dia(49, 12), true);
  return [...disp, solo].map((d) => en(dia(49, 12), () => calcularXp(d)));
}

test('XP: con dos dispositivos sale lo mismo que con uno solo', () => {
  let casos = 0, iguales = 0;
  for (const red of [1, 0.7]) for (let c = 1; c <= 60; c++) {
    const [a, b, solo] = dosDispositivos(c * 7919, red);
    if (!solo) continue;
    const quien = `caso ${c}, red ${red}`;
    assert.deepEqual([a.xp, a.racha], [b.xp, b.racha], `${quien}: los dos dispositivos coinciden`);
    assert.equal(a.racha, solo.racha, quien);
    if (red === 1) assert.equal(a.xp, solo.xp, quien);
    else { casos++; if (a.xp === solo.xp) iguales++; }
  }
  // Sin conexión tres de cada diez veces quedan diferencias sueltas: un dispositivo más de 4 semanas sin sincronizar, el premio de racha
  // de la semana siguiente o un récord contado sin conocer una marca del otro. Antes de la corrección fallaba la mayoría.
  assert.ok(iguales / casos >= 0.9, `${iguales} de ${casos}`);
});

test('XP: al mudarse de Caracas a Madrid, el entreno del domingo por la noche no completa dos semanas', () => {
  const caracas = (f) => enZona('America/Caracas', f);
  let d = vacio();
  caracas(() => { for (let w = 0; w < 6; w++) for (const k of w % 2 ? [1, 3, 5] : [1, 3, 5, 6]) { const t = new Date(2027, 0, 4 + 7 * w + k, 20).getTime(); d = cerrar({ ...d, sesiones: [ses(`${w}-${k}`, t), ...d.sesiones] }, t + 1); } });
  const t = caracas(() => new Date(2027, 1, 16, 10).getTime()), antes = caracas(() => { d = cerrar(d, t); return en(t, () => calcularXp(d)); }), despues = en(t, () => calcularXp(d));
  assert.deepEqual([despues.xp, despues.racha], [antes.xp, antes.racha]);
});

// ---------- Alimentos ----------
// USDA National Nutrient Database, Standard Reference 28: [número, kcal, proteína] por 100 g (huevo: 50 g; aceite: 100 ml a 0,915 g/ml).
const USDA = {
  pollo: ['05062', 120, 22.5], pavo: ['05219', 114, 23.66], carne: ['23562', 176, 20], cerdo: ['10024', 143, 21.43], atun: ['15184', 116, 25.51],
  salmon: ['15236', 208, 20.42], merluza: ['15132', 90, 18.31], gambas: ['15270', 85, 20.1], huevos: ['01123', 71.5, 6.28], claras: ['01124', 52, 10.9],
  queso: ['01228', 299, 18.09], yogur: ['01256', 59, 10.19], leche: ['01077', 61, 3.15], caraotas: ['16017', 130, 8.18], lentejas: ['16070', 116, 9.02],
  proteina_polvo: ['14066', 352, 78.13], harina: ['20422', 370, 7.11], arroz: ['20444', 365, 7.13], pasta: ['20120', 371, 13.04], pan: ['18069', 266, 8.85],
  patata: ['11352', 77, 2.05], batata: ['11507', 86, 1.57], tomate: ['11529', 18, 0.88], cebolla: ['11282', 40, 1.1], ajo: ['11215', 149, 6.36],
  pimiento: ['11821', 31, 0.99], zanahoria: ['11124', 41, 0.93], calabacin: ['11477', 17, 1.21], brocoli: ['11090', 34, 2.82], espinacas: ['11457', 23, 2.86],
  lechuga: ['11253', 15, 1.36], champinones: ['11260', 22, 3.09], aguacate: ['09037', 160, 2], aceite: ['04053', 809, 0], frutos: ['12061', 579, 21.15],
  platano: ['09040', 89, 1.09], manzana: ['09003', 52, 0.26], fresas: ['09316', 32, 0.67], sardinas: ['15088', 208, 24.62], requeson: ['01012', 98, 11.12],
  quinoa: ['20035', 368, 14.12], cuscus: ['20028', 376, 12.76], tortilla_trigo: ['18970', 297, 8.01], yuca: ['11134', 160, 1.36], maiz: ['11167', 86, 3.27],
  pepino: ['11205', 15, 0.65], berenjena: ['11209', 25, 0.98], coliflor: ['11135', 25, 1.92], judias: ['11052', 31, 1.83], guisantes: ['11304', 81, 5.42],
  naranja: ['09200', 47, 0.94], pina: ['09266', 50, 0.54], mantequilla_cacahuete: ['16098', 598, 22.21], garbanzos: ['16358', 139, 7.05], jamon: ['07028', 100, 16.9],
};

test('alimentos: calorías y proteína a menos de un 15 % de USDA', () => {
  const lejos = [];
  for (const [id, [, kcal, p]] of Object.entries(USDA)) {
    const x = INGREDIENTES.find((y) => y.id === id);
    // Por debajo de 5 kcal o 1 g de diferencia, el porcentaje solo mide el redondeo.
    if (Math.abs(x.kcal - kcal) > Math.max(5, kcal * 0.15)) lejos.push(`${id} kcal ${x.kcal}/${kcal}`);
    if (Math.abs(x.p - p) > Math.max(1, p * 0.15)) lejos.push(`${id} proteína ${x.p}/${p}`);
  }
  // Garbanzos: 9 g es el valor de los cocidos en casa (8,86 g, 16057); el de bote escurrido tiene 7,05 g.
  assert.deepEqual(lejos, ['garbanzos proteína 9/7.05']);
});

test('alimentos: las calorías cuadran con 4 · proteína + 4 · carbohidratos + 9 · grasa', () => {
  const lejos = INGREDIENTES.filter((x) => Math.abs(4 * x.p + 4 * x.h + 9 * x.g - x.kcal) > Math.max(5, x.kcal * 0.15)).map((x) => x.id);
  assert.deepEqual(lejos, ['brocoli']); // 34 kcal como en USDA: parte de sus carbohidratos es fibra
});

test('recetas: cada ración es la suma de sus ingredientes, y lo cocinado sale exacto de la despensa', () => {
  const azar = sorteo(3), de = (l) => l[Math.floor(azar() * l.length)];
  for (let c = 0; c < 3000; c++) {
    const ids = [...new Set(Array.from({ length: 1 + Math.floor(azar() * 6) }, () => de(INGREDIENTES).id))];
    const despensa = ids.filter(() => azar() < 0.5).map((ing) => ({ ing, cantidad: 1 + Math.round(azar() * 900) }));
    const r = generarReceta({ ids, despensa, metaProteina: de([null, 90, 200]), metaKcal: de([null, 1500, 3500]), proteinaHoy: azar() * 150, variante: Math.floor(azar() * 40), raciones: 1 + Math.floor(azar() * 6) });
    const total = (k) => r.lineas.reduce((a, l) => { const x = INGREDIENTES.find((y) => y.id === l.ing); return a + (x[k] * l.cantidad) / (x.unidad === 'ud' ? 1 : 100); }, 0);
    for (const k of ['p', 'kcal', 'h', 'g']) assert.ok(Math.abs(total(k) / r.raciones - r[k]) < 1e-6, ids.join());
    const d = cocinarReceta({ ...datosIniciales(), despensa }, r, { dia: '2027-01-01', variante: 0, delMenu: null, ahora: 1, ids: ['a', 'b', 'c'] });
    assert.ok(Math.abs(d.comida['2027-01-01'][0].proteina + d.sobras.reduce((a, s) => a + s.proteina * s.raciones, 0) - total('p')) < 1e-6, 'lo apuntado más las sobras');
    for (const s of despensa) { const usa = r.lineas.find((l) => l.ing === s.ing).cantidad; assert.ok(Math.abs((d.despensa.find((x) => x.ing === s.ing)?.cantidad ?? 0) - Math.max(0, s.cantidad - usa)) < 0.011, s.ing); }
  }
});
