// Pruebas de Comida y Cocina: deshacer sin perder nada (también entre dispositivos) y fechas de caducidad. Sin red.
//   node --import ./scripts/pruebas/registrar.mjs --test scripts/pruebas/comida.test.mjs
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

import { cocinarReceta, diasParaCaducar, fechaEscrita, generarMenu, generarReceta, listaCompra, parsearFecha, revertir } from '../../src/alimentos.ts';
import { aCantidad, aNumero, datosIniciales, formatoNum } from '../../src/datos.ts';
import { fusionarDatos, registrarCambios } from '../../src/fusion.ts';

const DIA = '2026-12-24';
const comida = (id, nombre = id) => ({ id, nombre, proteina: 31, kcal: 165 });
const base = () => ({
  ...datosIniciales(),
  rutinas: [],
  comida: { [DIA]: [comida('c3'), comida('c2'), comida('c1')] },
  despensa: [{ ing: 'arroz', cantidad: 900 }, { ing: 'pollo', cantidad: 800, caduca: '2026-12-30' }, { ing: 'atun', cantidad: 240 }],
  sobras: [{ id: 's1', titulo: 'Lentejas', raciones: 2, proteina: 30, kcal: 500, fecha: 5 }],
});
// Como en la app: el cambio y el deshacer pasan por `registrarCambios` (App.tsx) y se deshace comparando el antes y el después.
function accion(d, cambio, t) {
  let antes, despues;
  const hecho = registrarCambios(d, ((antes = d), (despues = cambio(d))), t);
  return { hecho, deshacer: (x, t2) => registrarCambios(x, revertir(x, antes, despues), t2) };
}
const sinMarcas = ({ ajustes, ...d }) => (void ajustes, d);
const quitarComida = (id) => (d) => ({ ...d, comida: { ...d.comida, [DIA]: d.comida[DIA].filter((x) => x.id !== id) } });
const quitarStock = (ing) => (d) => ({ ...d, despensa: d.despensa.filter((x) => x.ing !== ing) });
const quitarSobra = (id) => (d) => ({ ...d, sobras: d.sobras.filter((x) => x.id !== id) });

// ---------- deshacer en este dispositivo ----------
for (const [que, cambio] of [['una comida', quitarComida('c2')], ['algo de la despensa', quitarStock('pollo')], ['unas sobras', quitarSobra('s1')]])
  test(`quitar ${que} y deshacer lo deja todo igual: mismo id, mismos datos y mismo sitio`, () => {
    const d = base();
    const { hecho, deshacer } = accion(d, cambio, 1000);
    assert.notDeepEqual(sinMarcas(hecho), sinMarcas(d));
    assert.deepEqual(sinMarcas(deshacer(hecho, 2000)), sinMarcas(d));
  });

test('deshacer un «Añadir» quita solo eso y respeta lo que se apuntó después', () => {
  const { hecho, deshacer } = accion(base(), (d) => ({ ...d, comida: { ...d.comida, [DIA]: [comida('nueva'), ...d.comida[DIA]] } }), 1000);
  const luego = { ...hecho, comida: { ...hecho.comida, [DIA]: [comida('otra'), ...hecho.comida[DIA]] } };
  assert.deepEqual(deshacer(luego, 2000).comida[DIA].map((x) => x.id), ['otra', 'c3', 'c2', 'c1']);
});

test('comer unas sobras y deshacer devuelve la ración y quita la comida (también si era la última)', () => {
  const comer = (d) => ({
    ...d,
    comida: { ...d.comida, [DIA]: [comida('sobra'), ...d.comida[DIA]] },
    sobras: d.sobras.flatMap((y) => (y.raciones > 1 ? [{ ...y, raciones: y.raciones - 1 }] : [])),
  });
  for (const raciones of [2, 1]) {
    const d = base();
    d.sobras[0].raciones = raciones;
    const { hecho, deshacer } = accion(d, comer, 1000);
    assert.equal(hecho.sobras[0]?.raciones ?? 0, raciones - 1);
    assert.deepEqual(sinMarcas(deshacer(hecho, 2000)), sinMarcas(d));
  }
});

test('«Comprado» y deshacer: suma a lo que hubiera o lo crea, y al deshacer se resta solo lo comprado', () => {
  const comprar = (ing, n) => (d) => ({
    ...d,
    despensa: d.despensa.some((s) => s.ing === ing) ? d.despensa.map((s) => (s.ing === ing ? { ...s, cantidad: s.cantidad + n } : s)) : [...d.despensa, { ing, cantidad: n }],
  });
  for (const ing of ['arroz', 'brocoli']) {
    const { hecho, deshacer } = accion(base(), comprar(ing, 400), 1000);
    assert.deepEqual(deshacer(hecho, 2000).despensa, base().despensa, ing);
    // Entre medias se gastan 100 g (o llega de otro dispositivo): eso no se deshace.
    const gastado = { ...hecho, despensa: hecho.despensa.map((s) => (s.ing === ing ? { ...s, cantidad: s.cantidad - 100 } : s)) };
    assert.equal(deshacer(gastado, 2000).despensa.find((s) => s.ing === ing)?.cantidad, ing === 'arroz' ? 800 : undefined);
  }
});

test('crear un alimento propio y deshacer lo quita de tus alimentos y de la despensa', () => {
  const propio = { id: 'p_x', nombre: 'Seitán', tipo: 'proteina', unidad: 'g', compra: 100, por: 100, p: 25, kcal: 120, h: 4, g: 1, claves: ['seitan'] };
  const { hecho, deshacer } = accion(base(), (d) => ({ ...d, misAlimentos: [...d.misAlimentos, propio], despensa: [...d.despensa, { ing: 'p_x', cantidad: 200 }] }), 1000);
  assert.equal(hecho.misAlimentos.length, 1);
  assert.deepEqual(sinMarcas(deshacer(hecho, 2000)), sinMarcas(base()));
});

// ---------- deshacer entre dispositivos (marcas y lápidas de fusion.ts) ----------
for (const [que, cambio, esta] of [
  ['una comida', quitarComida('c2'), (d) => d.comida[DIA].some((x) => x.id === 'c2')],
  ['algo de la despensa', quitarStock('pollo'), (d) => d.despensa.some((x) => x.ing === 'pollo' && x.cantidad === 800 && x.caduca === '2026-12-30')],
  ['unas sobras', quitarSobra('s1'), (d) => d.sobras.some((x) => x.id === 's1')],
])
  test(`quitar ${que} y deshacer: resucita también en el dispositivo que ya había recibido el borrado`, () => {
    const inicial = base();
    const { hecho, deshacer } = accion(inicial, cambio, 1000);
    const otro = fusionarDatos(inicial, hecho); // el otro dispositivo recibe el borrado
    assert.equal(esta(otro), false, 'el borrado llega');
    const vuelto = deshacer(hecho, 2000);
    assert.equal(esta(fusionarDatos(otro, vuelto)), true, 'el otro lo recupera');
    assert.equal(esta(fusionarDatos(vuelto, otro)), true, 'y el borrado antiguo no se lo vuelve a llevar aquí');
    assert.equal(esta(fusionarDatos(vuelto, inicial)), true, 'ni al encontrarse con una copia de antes');
  });

test('deshacer un «Añadir» que ya se había subido: no reaparece al sincronizar', () => {
  const { hecho, deshacer } = accion(base(), (d) => ({ ...d, comida: { ...d.comida, [DIA]: [comida('nueva'), ...d.comida[DIA]] } }), 1000);
  const nube = fusionarDatos(base(), hecho);
  assert.ok(nube.comida[DIA].some((x) => x.id === 'nueva'));
  assert.ok(!fusionarDatos(deshacer(hecho, 2000), nube).comida[DIA].some((x) => x.id === 'nueva'));
});

test('lo que llega de otro dispositivo mientras se ve «Deshacer» no se pierde', () => {
  const inicial = base();
  const { hecho, deshacer } = accion(inicial, quitarComida('c2'), 1000);
  const delOtro = registrarCambios(inicial, { ...inicial, comida: { ...inicial.comida, [DIA]: [comida('del-otro'), ...inicial.comida[DIA]] } }, 1500);
  const ids = deshacer(fusionarDatos(hecho, delOtro), 2000).comida[DIA].map((x) => x.id).sort();
  assert.deepEqual(ids, ['c1', 'c2', 'c3', 'del-otro']);
});

// ---------- «La hago» ----------
const receta = (d, ids = ['pollo', 'arroz'], raciones = 2) => generarReceta({ ids, despensa: d.despensa, metaProteina: 150, metaKcal: 2600, proteinaHoy: 0, variante: 0, raciones });
const cocinar = (r, n, delMenu = null) => (d) => cocinarReceta(d, r, { dia: DIA, variante: 0, delMenu, ahora: n, ids: [`comida${n}`, `sobra${n}`, `hecha${n}`] });

test('«La hago» gasta la despensa, apunta la comida, guarda las sobras y se puede repetir', () => {
  const d = base();
  const r = receta(d);
  const x = cocinar(r, 1000)(d);
  for (const l of r.lineas) assert.equal(x.despensa.find((s) => s.ing === l.ing)?.cantidad ?? 0, d.despensa.find((s) => s.ing === l.ing).cantidad - l.cantidad);
  assert.equal(x.comida[DIA][0].nombre, r.titulo);
  assert.equal(x.sobras[0].raciones, 1);
  assert.equal(x.recetasHechas[0].titulo, r.titulo);
});

test('«Deshacer» de «La hago» la quita de Repetir; si ya la habías hecho otro día, vuelve la de entonces', () => {
  const d = base();
  const r = receta(d);
  const primera = accion(d, cocinar(r, 1000), 1000);
  assert.deepEqual(sinMarcas(primera.deshacer(primera.hecho, 2000)), sinMarcas(d), 'como si no se hubiera hecho');

  const otras = Array.from({ length: 14 }, (_, k) => ({ id: `o${k}`, titulo: `Plato ${k}`, ids: ['atun'], variante: 0, fecha: 900 - k }));
  for (const previas of [[{ id: 'antigua', titulo: r.titulo, ids: ['pollo', 'arroz'], variante: 3, fecha: 950 }, ...otras], [...otras, { id: 'o14', titulo: 'Plato 14', ids: ['atun'], variante: 0, fecha: 1 }]]) {
    const con = { ...d, recetasHechas: previas };
    const { hecho, deshacer } = accion(con, cocinar(r, 1000), 1000);
    assert.equal(hecho.recetasHechas.length, 15);
    assert.equal(hecho.recetasHechas[0].id, 'hecha1000');
    const vuelto = deshacer(hecho, 2000);
    assert.deepEqual(vuelto.recetasHechas, previas, 'mismas recetas, mismo orden, también la que se cayó por el límite de 15');
    // y sigue contando al sincronizar con quien ya vio lo cocinado
    assert.deepEqual(fusionarDatos(fusionarDatos(con, hecho), vuelto).recetasHechas.map((x) => x.id).sort(), previas.map((x) => x.id).sort());
  }
});

test('«Deshacer» devuelve a la despensa lo que se acabó del todo, con su caducidad', () => {
  const d = { ...base(), despensa: [{ ing: 'pollo', cantidad: 60, caduca: '2026-12-26' }, { ing: 'arroz', cantidad: 900 }] };
  const { hecho, deshacer } = accion(d, cocinar(receta(d), 1000), 1000);
  assert.ok(!hecho.despensa.some((s) => s.ing === 'pollo'));
  assert.deepEqual(deshacer(hecho, 2000).despensa, d.despensa);
});

test('desde el menú: marca ese plato como hecho, lo desmarca al deshacer y no toca otro si el menú ha cambiado', () => {
  const opciones = { despensa: [], metaProteina: 150, metaKcal: 2600, prohibido: new Set(), desde: 3 };
  const menu = generarMenu({ ...opciones, semilla: 0 });
  const d = { ...base(), menu };
  const plato = menu[1].comidas[1];
  const delMenu = { ids: plato.ids, dia: 1, comida: 1 };
  const { hecho, deshacer } = accion(d, cocinar(receta(d, plato.ids), 1000, delMenu), 1000);
  assert.equal(hecho.menu.flatMap((m) => m.comidas).filter((x) => x.hecha).length, 1);
  assert.equal(hecho.menu[1].comidas[1].hecha, true);
  assert.deepEqual(deshacer(hecho, 2000).menu, menu);
  const cambiado = { ...d, menu: generarMenu({ ...opciones, semilla: 1 }) };
  assert.equal(cocinar(receta(d, plato.ids), 1000, delMenu)(cambiado).menu.flatMap((m) => m.comidas).filter((x) => x.hecha).length, 0);
  assert.ok(listaCompra(menu, []).length > 0);
});

// ---------- cantidades escritas ----------
test('«1.500» en gramos, ml o kcal son mil quinientos, y la proteína conserva los decimales', () => {
  for (const [t, n] of [['1.500', 1500], ['1500', 1500], ['1.500,5', 1500.5], ['750,5', 750.5], ['750.5', 750.5], ['0', 0], ['', 0]]) assert.equal(aCantidad(t), n, t);
  assert.equal(aNumero('24.5'), 24.5);
  assert.equal(aNumero('24,5'), 24.5);
});

test('lo que enseña la despensa se vuelve a leer igual: tocar el campo sin cambiarlo no altera la cantidad', () => {
  for (const n of [0, 0.5, 12, 80, 750.5, 1000, 1500, 1234.56, 12000]) assert.equal(aCantidad(formatoNum(n)), n);
});

// ---------- caducidades ----------
const con = (ahora, f) => {
  mock.timers.enable({ apis: ['Date'], now: new Date(ahora) });
  try {
    f();
  } finally {
    mock.timers.reset();
  }
};

test('una caducidad que no existe no se acepta (días del mes y bisiestos)', () => {
  con('2026-12-25T12:00:00', () => {
    for (const x of ['31-2', '31/2', '30/02', '29/2/27', '29/02/2100', '31/4', '31/6', '31/9', '31/11', '0/5', '5/0', '5/13', '32/1', '5', 'mañana', '5/3/202', '5/3/1927', '1/2/3/4', ''])
      assert.equal(parsearFecha(x), null, x);
    assert.equal(parsearFecha('28/2'), '2027-02-28');
    assert.equal(parsearFecha('29/2/28'), '2028-02-29');
    assert.equal(parsearFecha('29-02-2028'), '2028-02-29');
    assert.equal(parsearFecha(' 31/12 '), '2026-12-31');
    assert.equal(parsearFecha('5/3/27'), '2027-03-05');
    assert.equal(parsearFecha('30/4'), '2027-04-30');
  });
});

test('sin año se entiende la próxima, y el 29 de febrero depende del año que toque', () => {
  con('2027-12-01T12:00:00', () => assert.equal(parsearFecha('29/2'), '2028-02-29'));
  con('2028-01-10T12:00:00', () => assert.equal(parsearFecha('29/2'), '2028-02-29'));
  con('2026-12-25T12:00:00', () => assert.equal(parsearFecha('29/2'), null));
  con('2026-12-25T12:00:00', () => assert.equal(parsearFecha('20/12'), '2026-12-20')); // caducado hace poco
});

test('la caducidad guardada se escribe sin año si se sobreentiende y con él si no; volver a leerla da la misma', () => {
  con('2026-12-25T12:00:00', () => {
    assert.equal(fechaEscrita('2027-03-05'), '05/03');
    assert.equal(fechaEscrita('2028-03-05'), '05/03/28');
    assert.equal(fechaEscrita('2028-02-29'), '29/02/28');
    for (const f of ['2026-12-31', '2027-03-05', '2028-03-05', '2028-02-29', '2026-05-01']) assert.equal(parsearFecha(fechaEscrita(f)), f);
    assert.equal(diasParaCaducar({ caduca: '2026-12-26' }), 1);
  });
});
