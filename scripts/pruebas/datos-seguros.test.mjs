// Pruebas de src/datos.ts: leer y guardar sin perder nada (copias a medias, datos dañados, almacenamiento lleno) y registrar bien un entreno.
//   node --import ./scripts/pruebas/registrar.mjs --test scripts/pruebas/datos-seguros.test.mjs
import AsyncStorage from '@react-native-async-storage/async-storage';
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CLAVE, aCantidad, aNumero, cargar, cerrarActivo, claveDia, copiaDanada, datosIniciales, esCopiaValida, guardar, historial, iniciarActivo, limpiar,
  olvidarCopiaDanada, sanear,
} from '../../src/datos.ts';
import { datosDemo } from '../../src/demo.ts';
import { fusionarDatos, registrarCambios } from '../../src/fusion.ts';
import { generarPlan, referenciaSerie } from '../../src/reglas.ts';
import { canonico } from '../../src/sincronizacion.ts';
import { calcularXp } from '../../src/xp.ts';
import { escenarios } from './escenarios.mjs';

const json = (x) => JSON.parse(JSON.stringify(x));
const perfil = {
  sexo: 'h', edad: 30, altura: 178, peso: 80, objetivo: 'musculo', objetivo2: null, dias: 3, diasSemana: [0, 2, 4], descargaHasta: null,
  nivel: 'intermedio', equipo: 'gym', enfasis: 'ninguno', ajusteKcal: 0, ultimaRevision: null,
};
const ses = (id, fecha, ejercicios = [{ nombre: 'Press', series: [{ peso: 60, reps: 8 }] }]) => ({ id, rutinaNombre: 'Torso', fecha, minutos: 50, ejercicios });
const conReloj = (t, f) => { const real = Date.now; Date.now = () => t; try { return f(); } finally { Date.now = real; } };

// ---------- sanear ----------
const completos = () => {
  const d = datosDemo();
  const libro = calcularXp(d).libro;
  const con = {
    ...d,
    activo: iniciarActivo(d.rutinas[0], d.sesiones),
    sobras: [{ id: 'so1', titulo: 'Guiso', raciones: 2, proteina: 30, kcal: 500, fecha: 1_790_000_000_000 }],
    misAlimentos: [{ id: 'p_1', nombre: 'Seitán', tipo: 'proteina', unidad: 'g', compra: 100, por: 100, p: 25, kcal: 150, h: 4, g: 2, claves: ['seitán'] }],
    preferencias: { dieta: 'vegetariana', grupos: ['Gluten'], noGusta: ['atun'] },
    menu: [{ dia: 0, comidas: [{ momento: 'Comida', ids: ['pollo'], variante: 0, titulo: 'Pollo', p: 30, kcal: 400, lineas: [{ ing: 'pollo', cantidad: 150 }], hecha: false }] }],
    agua: { '2026-12-01': 1500 }, animo: { '2026-12-01': { sueno: 2, energia: 0 } }, voz: true,
    misiones: { omitidas: { '2026-12-01': ['agua'] }, hechas: {} },
    ajustes: {
      apariencia: { tema: 'oro', personal: null, modo: 'auto', texto: 1.15 }, inicio: { ocultas: ['agua'] },
      arena: { visible: 'nadie', compartir: { entrenos: true, racha: true, medallas: false, records: false, retos: true }, apodo: 'Ana' },
      xp: libro, dificultad: { cambio: 5, silenciarHasta: 9 }, consentimientos: { sensaciones: { valor: true, v: 1, ts: 7, retirado: 3 } }, campoFuturo: { a: 1 },
    },
    campoFuturo: ['x'],
  };
  return registrarCambios({ ...con, agua: {} }, con, 1_790_000_000_001);
};

test('sanear: con datos correctos devuelve lo mismo, campo a campo (demo, escenarios y un documento con todos los campos)', () => {
  const casos = { iniciales: datosIniciales(), demo: datosDemo(), completos: completos(), ...Object.fromEntries(Object.entries(escenarios).map(([k, f]) => [`escenario ${k}`, f()])) };
  for (const [nombre, d] of Object.entries(casos)) {
    const leido = json(d);
    assert.equal(limpiar(leido), leido, `${nombre}: ni siquiera cambia la referencia`);
    const s = sanear(leido);
    for (const k of Object.keys(leido)) assert.equal(canonico(s[k]), canonico(leido[k]), `${nombre}: ${k}`);
    assert.equal(canonico(s), canonico(leido), nombre);
    assert.equal(canonico(fusionarDatos(s, leido)), canonico({ ...leido, ajustes: leido.ajustes ?? {} }), `${nombre}: la fusión no ve ningún cambio`);
  }
});

test('sanear: un documento antiguo (sin los campos que llegaron después) se completa sin tocar lo que trae', () => {
  const { voz: _v, medallasVistas: _m, precios: _p, animo: _a, medidas: _me, ...viejo } = json({ ...datosIniciales(), perfil, sesiones: [ses('a', 1_700_000_000_000)] });
  assert.equal(limpiar(viejo), viejo);
  const s = sanear(viejo);
  assert.deepEqual([s.voz, s.medallasVistas, s.precios, s.animo, s.medidas], [false, [], {}, {}, {}]);
  assert.deepEqual(s.perfil, perfil);
});

test('sanear: cada campo con un tipo imposible vuelve a su valor inicial y el resto se conserva', () => {
  const bueno = json(completos());
  const inicial = datosIniciales();
  for (const k of Object.keys(inicial))
    for (const malo of [null, 7, 'x', true, [null], [5], { a: null }, [[]]]) {
      const s = sanear({ ...bueno, [k]: malo });
      for (const otro of Object.keys(inicial)) if (otro !== k) assert.equal(canonico(s[otro]), canonico(bueno[otro]), `${k} = ${JSON.stringify(malo)} no toca ${otro}`);
      // Lo que quede tiene que poder usarse: estos recorridos son los que rompían la pantalla.
      calcularXp(s);
      registrarCambios(s, { ...s, voz: !s.voz }, 5);
      s.rutinas.forEach((r) => r.ejercicios.map((e) => e.nombre.trim()));
      Object.values(s.comida).forEach((l) => l.reduce((n, x) => n + x.proteina, 0));
      Object.entries(s.agua).forEach(([, v]) => assert.equal(typeof v, 'number'));
      s.preferencias.grupos.concat(s.preferencias.noGusta);
      s.activo?.ejercicios.map((e) => e.series.length);
    }
  assert.deepEqual(sanear({ ...bueno, agua: null }).agua, {});
  assert.equal(sanear({ ...bueno, menu: 'x' }).menu, null);
  assert.equal(sanear({ ...bueno, descanso: 'x' }).descanso, 90);
  for (const raro of [null, undefined, 3, 'x', []]) assert.equal(sanear(raro).sesiones.length, 0);
});

test('sanear: descarta los entrenos, rutinas y ejercicios que no lo son, y solo esos', () => {
  const s = sanear({
    rutinas: [null, { id: 'r0' }, { id: 'r1', nombre: 'Buena', ejercicios: [{ id: 'e1', nombre: 'Press', series: 3, reps: 8 }, { id: 'e2' }, 4], extra: 1 }, { id: 'r2', nombre: 'Nada aprovechable', ejercicios: [{}] }],
    sesiones: [{}, ses('a', 1_700_000_000_000), { ...ses('b', 1_700_000_100_000), ejercicios: [{ nombre: 'Press' }, { nombre: 'Remo', series: [null, { peso: null, reps: 8 }] }] }, { ...ses('c', 'ayer') }, ses('d', 1e300)],
  });
  assert.deepEqual(s.rutinas, [{ id: 'r1', nombre: 'Buena', ejercicios: [{ id: 'e1', nombre: 'Press', series: 3, reps: 8 }], extra: 1 }]);
  assert.deepEqual(s.sesiones.map((x) => x.id), ['a', 'b']);
  assert.deepEqual(s.sesiones[1].ejercicios, [{ nombre: 'Remo', series: [{ peso: 0, reps: 8 }] }]);
});

test('sanear: un entreno bueno sin identificador no se tira; recibe siempre el mismo', () => {
  const { id: _id, ...sin } = ses('x', 1_700_000_000_000);
  const [a, b] = [sanear({ sesiones: [sin] }), sanear({ sesiones: [json(sin)] })];
  assert.equal(a.sesiones.length, 1);
  assert.ok(a.sesiones[0].id);
  assert.equal(a.sesiones[0].id, b.sesiones[0].id);
});

test('sanear: un perfil corregible se corrige; sin los números básicos se vuelve a preguntar', () => {
  assert.equal(sanear({ perfil: { ...perfil, peso: null } }).perfil, null);
  assert.equal(sanear({ perfil: {} }).perfil, null);
  const p = sanear({ perfil: { ...perfil, dias: 9, enfasis: ['pecho', 'orejas'], objetivo2: 'volar', equipo: 'nave' } }).perfil;
  assert.deepEqual([p.dias, p.enfasis, p.objetivo2 ?? null, p.equipo], [3, ['pecho'], null, 'gym']);
  assert.equal(generarPlan(p).length, 3, 'con el perfil corregido se puede generar un plan');
});

test('esCopiaValida: acepta copias reales y las recuperables; rechaza lo que no es una copia', () => {
  assert.equal(esCopiaValida(json(datosDemo())), true);
  assert.equal(esCopiaValida(json({ ...datosIniciales(), agua: null })), true);
  for (const mala of [null, 5, 'x', [], {}, { rutinas: [] }, { rutinas: {}, sesiones: {} }, { rutinas: [], sesiones: [{}] }]) assert.equal(esCopiaValida(mala), false, JSON.stringify(mala));
});

test('lo dañado que llega de la nube tampoco entra al fusionar', () => {
  const base = { ...datosIniciales(), rutinas: [], sesiones: [ses('a', 5)] };
  const m = fusionarDatos(base, { sesiones: [{ id: 'mal' }, ses('b', 6)], rutinas: [{ id: 'mal' }], despensa: [{ ing: 'pollo' }], agua: null, comida: { '2026-12-01': 4 } });
  assert.deepEqual(m.sesiones.map((x) => x.id), ['b', 'a']);
  assert.deepEqual([m.rutinas, m.agua], [[], {}]);
});

// ---------- Leer y guardar ----------
const fallando = async (metodos, f) => {
  const reales = Object.fromEntries(Object.keys(metodos).map((k) => [k, AsyncStorage[k]]));
  Object.assign(AsyncStorage, metodos);
  try { return await f(); } finally { Object.assign(AsyncStorage, reales); }
};
const llena = async () => { throw Object.assign(new Error('lleno'), { name: 'QuotaExceededError' }); };

test('guardar: dice si se pudo escribir y nunca lanza', async () => {
  const d = datosIniciales();
  assert.equal(await guardar(d), true);
  assert.equal(await fallando({ setItem: llena }, () => guardar(d)), false);
  assert.equal(await guardar(d), true);
  assert.equal(canonico(await cargar()), canonico(d));
});

test('cargar: lo dañado se aparta, se puede recuperar y olvidar', async () => {
  await olvidarCopiaDanada();
  for (const roto of ['{"rutinas":[{"id"', 'null', '[]', '5']) {
    await AsyncStorage.setItem(CLAVE, roto);
    assert.equal((await cargar()).sesiones.length, 0);
    assert.equal(await copiaDanada(), roto);
  }
  await olvidarCopiaDanada();
  assert.equal(await copiaDanada(), null);
});

test('cargar: si no cabe la copia de lo dañado, la app arranca igualmente y el original no se pierde', async () => {
  await olvidarCopiaDanada();
  await AsyncStorage.setItem(CLAVE, '{"rutinas":');
  // Almacenamiento lleno: solo cabe algo si antes se libera el sitio del original.
  const real = AsyncStorage.setItem;
  const setItem = async (k, v) => ((await AsyncStorage.getItem(CLAVE)) !== null && k !== CLAVE ? llena() : real(k, v));
  const d = await fallando({ setItem }, () => cargar());
  assert.equal(d.sesiones.length, 0);
  assert.equal(await copiaDanada(), '{"rutinas":');
  await olvidarCopiaDanada();
  await AsyncStorage.setItem(CLAVE, '{"rutinas":');
  assert.equal((await fallando({ setItem: llena }, () => cargar())).sesiones.length, 0, 'ni siquiera sin poder escribir nada');
});

test('cargar: si hay que quitar algo, se guarda aparte el original (sin pisar uno anterior)', async () => {
  await olvidarCopiaDanada();
  const texto = JSON.stringify({ ...datosIniciales(), sesiones: [ses('a', 1_700_000_000_000), {}] });
  await AsyncStorage.setItem(CLAVE, texto);
  assert.deepEqual((await cargar()).sesiones.map((x) => x.id), ['a']);
  assert.equal(await copiaDanada(), texto);
  await AsyncStorage.setItem(CLAVE, JSON.stringify({ ...datosIniciales(), agua: null }));
  assert.deepEqual((await cargar()).agua, {});
  assert.equal(await copiaDanada(), texto);
  await olvidarCopiaDanada();
  await AsyncStorage.setItem(CLAVE, JSON.stringify(datosDemo()));
  await cargar();
  assert.equal(await copiaDanada(), null, 'con datos buenos no se aparta nada');
});

test('cargar: si el navegador no deja leer, se arranca pero no se escribe encima de lo que haya', async () => {
  const d = { ...datosIniciales(), sesiones: [ses('a', 1_700_000_000_000)] };
  await guardar(d);
  const vacio = await fallando({ getItem: llena }, () => cargar());
  assert.equal(vacio.sesiones.length, 0);
  assert.equal(await guardar(vacio), false);
  assert.equal((await cargar()).sesiones.length, 1, 'lo guardado sigue ahí');
  assert.equal(await guardar(d), true);
});

// ---------- Números ----------
test('aNumero: los puntos de millar solo cuando no hay duda', () => {
  const casos = [['1.5', 1.5], ['1,5', 1.5], ['62,5', 62.5], ['62.500', 62.5], ['0.500', 0.5], ['1.500,5', 1500.5], ['12.345,', 12345], ['1.500.000', 1500000], [' 80 ', 80], ['', 0], ['-3', 0], ['abc', 0], [',5', 0.5]];
  for (const [t, n] of casos) assert.equal(aNumero(t), n, t);
});
test('aCantidad: en gramos, mililitros o kcal «1.500» son mil quinientos', () => {
  for (const [t, n] of [['1.500', 1500], ['1.5', 1.5], ['0.500', 0.5], ['1.500,5', 1500.5], ['250', 250], ['12.000', 12000], ['1,5', 1.5], ['', 0]]) assert.equal(aCantidad(t), n, t);
});

// ---------- Entreno ----------
const HORA = 3600000;
const lunes20h = new Date(2026, 11, 21, 20, 0).getTime();
const hacer = (a, series = 2) => ({ ...a, ejercicios: a.ejercicios.map((e, i) => ({ ...e, series: e.series.map((s, j) => (i === 0 && j < series ? { peso: '60', reps: '8', hecha: true } : s)) })) });
const plan = generarPlan(perfil);

test('un entreno cuenta en el día en que se empezó', () => {
  const a = hacer(conReloj(new Date(2026, 11, 27, 23, 30).getTime(), () => iniciarActivo(plan[0], [])));
  const s = conReloj(new Date(2026, 11, 28, 0, 20).getTime(), () => cerrarActivo(a));
  assert.equal(claveDia(s.fecha), '2026-12-27');
  assert.equal(s.minutos, 50);
});

test('un entreno olvidado abierto: fecha del inicio y una duración estimada por las series hechas', () => {
  const a = hacer(conReloj(lunes20h, () => iniciarActivo(plan[0], [])), 4);
  const s = conReloj(lunes20h + 14 * HORA, () => cerrarActivo(a));
  assert.equal(claveDia(s.fecha), '2026-12-21');
  assert.ok(s.minutos >= 5 && s.minutos <= 30, `4 series no son ${s.minutos} minutos`);
  assert.equal(conReloj(lunes20h + 3.5 * HORA, () => cerrarActivo(a)).minutos, 210, 'por debajo de 4 h se respeta lo medido');
  const muchas = { ...a, ejercicios: Array.from({ length: 60 }, () => a.ejercicios[0]) };
  assert.ok(conReloj(lunes20h + 14 * HORA, () => cerrarActivo(muchas)).minutos <= 240);
  const adelantado = conReloj(lunes20h - HORA, () => cerrarActivo(a));
  assert.deepEqual([adelantado.fecha, adelantado.minutos], [lunes20h - HORA, 1], 'con el reloj atrasado no queda en el futuro');
});

test('las series del entreno son las de la rutina, no las de la última vez', () => {
  const nombre = plan[0].ejercicios[0].nombre;
  const antes = [ses('a', 1000, [{ nombre, series: Array.from({ length: 6 }, () => ({ peso: 60, reps: 8 })) }])];
  const r = { ...plan[0], ejercicios: [{ ...plan[0].ejercicios[0], series: 3 }] };
  assert.equal(iniciarActivo(r, antes).ejercicios[0].series.length, 3);
  assert.equal(iniciarActivo(r, antes, true).ejercicios[0].series.length, 2);
  assert.equal(iniciarActivo({ ...r, ejercicios: [{ ...r.ejercicios[0], series: 1 }] }, antes, true).ejercicios[0].series.length, 1, 'en descarga nunca más de lo normal');
});

test('serie hecha con el campo vacío: vale lo que se veía en el campo, no 0×0', () => {
  const nombre = plan[0].ejercicios[0].nombre;
  const antes = [ses('a', 1000, [{ nombre, series: [{ peso: 80, reps: 8 }, { peso: 77.5, reps: 7 }] }])];
  const a = iniciarActivo(plan[0], antes);
  a.ejercicios[0].series = [{ peso: '', reps: '', hecha: true }, { peso: '', reps: '6', hecha: true }, { peso: '0', reps: '0', hecha: true }];
  const con = cerrarActivo(a, (e, j) => referenciaSerie(a, e, j, antes, false));
  assert.deepEqual(con.ejercicios[0].series, [{ peso: 80, reps: 8 }, { peso: 77.5, reps: 6 }, { peso: 0, reps: 0 }], 'lo escrito manda, también un 0');
  assert.deepEqual(cerrarActivo(a).ejercicios[0].series[0], { peso: 0, reps: a.ejercicios[0].objetivo }, 'sin referencia, el objetivo de repeticiones');
});

test('referenciaSerie: en descarga nunca más peso del normal ni cero', () => {
  const a = { ...iniciarActivo(plan[0], [], true) };
  const x = a.ejercicios[0];
  const kg = (peso) => aNumero(referenciaSerie(a, x, 0, [ses('a', 1000, [{ nombre: x.nombre, series: [{ peso, reps: 10 }] }])], false).peso);
  for (const p of [1, 2, 3, 4, 6, 10, 20]) assert.ok(kg(p) > 0 && kg(p) <= p, `${p} kg → ${kg(p)}`);
  assert.deepEqual([kg(60), kg(100), kg(0)], [50, 85, 0], 'los pesos normales siguen igual');
});

test('historial: si alguna vez se usó peso se comparan kilos; si no, repeticiones', () => {
  const d = (id, t, peso, reps) => ses(id, t, [{ nombre: 'Dominadas', series: [{ peso, reps }] }]);
  assert.deepEqual(historial([d('c', 3, 7.5, 5), d('b', 2, 5, 6), d('a', 1, 0, 12)], 'Dominadas').map((x) => x.max), [5, 7.5]);
  assert.deepEqual(historial([d('b', 2, 0, 14), d('a', 1, 0, 12)], 'Dominadas').map((x) => x.max), [12, 14]);
});
