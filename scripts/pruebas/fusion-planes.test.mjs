// Pruebas de src/fusion.ts: un solo plan del coach al juntar dispositivos y primeras anotaciones del día.
//   node --import ./scripts/pruebas/registrar.mjs --test scripts/pruebas/fusion-planes.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { volumenMedio } from '../../src/atributos.ts';
import { claveDia, datosIniciales, nuevoId } from '../../src/datos.ts';
import { fusionarDatos, registrarCambios } from '../../src/fusion.ts';
import { generarPlan } from '../../src/reglas.ts';
import { canonico } from '../../src/sincronizacion.ts';

const DIA = 86400000;
const T = new Date(2026, 11, 1, 10).getTime();
const perfil = (dias, diasSemana) => ({
  sexo: 'h', edad: 30, altura: 178, peso: 80, objetivo: 'musculo', objetivo2: null, dias, diasSemana, descargaHasta: null, nivel: 'intermedio', equipo: 'gym', enfasis: 'ninguno', ajusteKcal: 0, ultimaRevision: null,
});
const P4 = perfil(4, [0, 1, 3, 4]);
const P3 = perfil(3, [0, 2, 4]);
// Como en la app: el reloj de la persona decide los identificadores y las marcas.
const conReloj = (t, f) => { const real = Date.now; Date.now = () => t; try { return f(); } finally { Date.now = real; } };
const nuevoMovil = (t) => conReloj(t, datosIniciales);
const crearPlan = (d, p, t) => conReloj(t, () => registrarCambios(d, { ...d, perfil: p, rutinas: generarPlan(p) }, t));
const orden = (d) => canonico({ ...d, rutinas: [...d.rutinas].sort((a, b) => (a.id < b.id ? -1 : 1)) });
const nombres = (d) => d.rutinas.map((r) => r.nombre).sort();
const propia = (id, nombre = 'La mía') => ({ id, nombre, ejercicios: [{ id: `e${id}`, nombre: 'Press', series: 3, reps: 8 }] });

const cuenta = crearPlan(nuevoMovil(T), P4, T + 1000);
const movil = crearPlan(nuevoMovil(T + 9 * DIA), P3, T + 9 * DIA + 1000);

test('entrar en la cuenta desde un móvil con plan propio: queda un solo plan, el último que se hizo, con su perfil', () => {
  const m = fusionarDatos(cuenta, movil);
  assert.deepEqual(nombres(m), nombres(movil));
  assert.equal(m.perfil.dias, 3, 'el plan que queda es el del perfil que queda');
  assert.equal(volumenMedio(m).plan, volumenMedio(movil).plan, 'las series del plan no se cuentan dos veces');
  assert.equal(orden(m), orden(fusionarDatos(movil, cuenta)), 'igual en los dos dispositivos');
  assert.equal(fusionarDatos(m, cuenta), m, 'volver a fusionar no cambia nada');
  assert.equal(fusionarDatos(m, movil), m);
});

test('dos planes con los mismos días (hechos a la vez en dos dispositivos) tampoco se duplican', () => {
  const [a, b] = [crearPlan(nuevoMovil(T), P4, T + 1000), crearPlan(nuevoMovil(T), P4, T + 1003)];
  const m = fusionarDatos(a, b);
  assert.deepEqual(nombres(m), ['Pierna A', 'Pierna B', 'Torso A', 'Torso B']);
  assert.equal(orden(m), orden(fusionarDatos(b, a)));
});

test('una cuenta que ya tenía el plan duplicado se arregla sola', () => {
  const doble = { ...movil, rutinas: [...cuenta.rutinas, ...movil.rutinas] };
  assert.deepEqual(nombres(fusionarDatos(doble, cuenta)), nombres(movil));
  const limpio = fusionarDatos(doble, doble);
  assert.equal(fusionarDatos(limpio, doble), limpio);
});

test('las rutinas propias y las del coach que has editado no se pierden nunca', () => {
  const editada = { ...cuenta.rutinas[0], personalizada: true, ejercicios: cuenta.rutinas[0].ejercicios.slice(0, 2) };
  const c = registrarCambios(cuenta, { ...cuenta, rutinas: [editada, ...cuenta.rutinas.slice(1), propia('p1')] }, T + 2 * DIA);
  const l = registrarCambios(movil, { ...movil, rutinas: [...movil.rutinas, propia('p2', 'Otra mía')] }, T + 9 * DIA + 5000);
  for (const m of [fusionarDatos(c, l), fusionarDatos(l, c)]) {
    assert.deepEqual(nombres(m), ['Cuerpo completo A', 'Cuerpo completo B', 'Cuerpo completo C', 'La mía', 'Otra mía', 'Torso A'].sort());
    const r = m.rutinas.find((x) => x.nombre === 'Torso A');
    assert.equal(r.ejercicios.length, 2, 'con tus cambios');
    assert.ok(!r.deCoach && r.dia === undefined, 'pasa a ser tuya, sin día, como al rehacer el plan: no duplica «Esta semana»');
  }
  // Si es del plan que queda, sigue siendo del plan.
  const l2 = registrarCambios(movil, { ...movil, rutinas: movil.rutinas.map((r, i) => (i ? r : { ...r, personalizada: true })) }, T + 10 * DIA);
  const m2 = fusionarDatos(cuenta, l2);
  assert.equal(m2.rutinas.filter((r) => r.deCoach).length, 3);
  assert.equal(m2.rutinas.filter((r) => r.personalizada).length, 1);
});

test('rutinas de ejemplo: un solo juego, y ninguno si ya hay plan', () => {
  const [a, b] = [{ ...nuevoMovil(T), agua: { x: 1 } }, { ...nuevoMovil(T + DIA), agua: { y: 1 } }];
  assert.deepEqual(nombres(fusionarDatos(a, b)), ['Empuje', 'Pierna', 'Tirón']);
  assert.equal(orden(fusionarDatos(a, b)), orden(fusionarDatos(b, a)));
  assert.deepEqual(nombres(fusionarDatos(cuenta, b)), nombres(cuenta));
  // Un ejemplo editado ya no lleva la marca de ejemplo (App.tsx): es una rutina tuya.
  const { ejemplo: _e, ...mia } = b.rutinas[0];
  const c = registrarCambios(b, { ...b, rutinas: [{ ...mia, nombre: 'Mi empuje' }, ...b.rutinas.slice(1)] }, T + 2 * DIA);
  assert.ok(nombres(fusionarDatos(a, c)).includes('Mi empuje'));
  assert.ok(nombres(fusionarDatos(cuenta, c)).includes('Mi empuje'));
});

test('propiedad: con planes rehechos, editados y rutinas propias en 3 dispositivos, el orden de fusión no importa', () => {
  let x = 11;
  const azar = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
  for (let caso = 0; caso < 120; caso++) {
    let t = T;
    const disp = [cuenta, cuenta, movil].map((d) => d);
    for (let k = 0; k < 14; k++) {
      t += 60000 + Math.floor(azar() * DIA);
      const i = Math.floor(azar() * 3);
      const d = disp[i];
      const r = azar();
      const cambia = (rutinas) => { disp[i] = registrarCambios(d, { ...d, rutinas }, t); };
      if (r < 0.25) disp[i] = crearPlan(d, azar() < 0.5 ? P3 : P4, t);
      else if (r < 0.45 && d.rutinas.length) { const j = Math.floor(azar() * d.rutinas.length); cambia(d.rutinas.map((y, n) => (n === j ? { ...y, nombre: `${y.nombre}*`, ...(y.deCoach ? { personalizada: true } : {}) } : y))); }
      else if (r < 0.6) conReloj(t, () => cambia([...d.rutinas, propia(nuevoId(), `Propia ${k}`)]));
      else if (r < 0.7 && d.rutinas.length) cambia(d.rutinas.slice(1));
      else disp[i] = fusionarDatos(d, disp[Math.floor(azar() * 3)]);
    }
    const [A, B, C] = disp;
    assert.equal(orden(fusionarDatos(A, B)), orden(fusionarDatos(B, A)), `conmutativa, caso ${caso}`);
    const m = fusionarDatos(fusionarDatos(A, B), C);
    assert.equal(orden(m), orden(fusionarDatos(A, fusionarDatos(B, C))), `asociativa, caso ${caso}`);
    for (const d of [A, B, C, m]) assert.equal(orden(fusionarDatos(m, d)), orden(m), `idempotente, caso ${caso}`);
    const dias = m.rutinas.filter((r) => r.deCoach && !r.personalizada).map((r) => `${r.nombre}@${r.dia}`);
    assert.equal(new Set(dias).size, dias.length, `sin duplicados, caso ${caso}`);
  }
});

// ---------- Primera anotación del día ----------
test('primera anotación del día en dos dispositivos: gana la última, también sin haberla editado después', () => {
  const hoy = claveDia(T);
  const vacio = { ...datosIniciales(), rutinas: [] };
  const anota = (d, cambio, t) => registrarCambios(d, { ...d, ...cambio }, t);
  const manana = anota(anota(vacio, { agua: { [hoy]: 250 } }, T), { agua: { [hoy]: 500 } }, T + 1);
  const noche = anota(vacio, { agua: { [hoy]: 1500 } }, T + 9 * 3600000);
  for (const m of [fusionarDatos(manana, noche), fusionarDatos(noche, manana)]) assert.equal(m.agua[hoy], 1500);

  const d1 = anota(vacio, { despensa: [{ ing: 'pollo', cantidad: 500 }], animo: { [hoy]: { sueno: 2, energia: 2 } } }, T);
  const d2 = anota(vacio, { despensa: [{ ing: 'pollo', cantidad: 1000 }], animo: { [hoy]: { sueno: 0, energia: 1 } } }, T + 5);
  for (const m of [fusionarDatos(d1, d2), fusionarDatos(d2, d1)]) {
    assert.deepEqual(m.despensa, [{ ing: 'pollo', cantidad: 1000 }]);
    assert.deepEqual(m.animo[hoy], { sueno: 0, energia: 1 });
  }
});

test('restaurar una copia con un plan anterior: al sincronizar no vuelve a ganar el plan más nuevo de la nube', () => {
  const nube = crearPlan(cuenta, P3, T + 20 * DIA);
  const restaurado = registrarCambios(nube, { ...nube, rutinas: cuenta.rutinas, perfil: cuenta.perfil }, T + 21 * DIA);
  for (const m of [fusionarDatos(restaurado, nube), fusionarDatos(nube, restaurado)]) {
    assert.deepEqual(nombres(m), nombres(cuenta));
    assert.equal(m.perfil.dias, 4);
  }
});
