// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Una cuenta en dos dispositivos: entrar, sincronizar, apuntar y borrar sin conexión, y que otra cuenta no vea nada.
// Sirve igual contra la nube simulada (npm run pruebas:web -- entorno) que contra el entorno de pruebas de verdad:
//   FORJA_PRUEBA_WEB=https://pruebas.forjagym.app FORJA_PRUEBA_API=https://<forja-dev>.supabase.co FORJA_PRUEBA_CUENTAS=<cuentas-de-prueba.json> \
//     node scripts/pruebas/e2e-entorno.mjs <carpeta temporal>
// Al terminar quita lo que ha apuntado. Se niega a usar la web o la base de datos de producción.
import { readFileSync } from 'node:fs';

import { API, WEB, cuenta, dispositivo, espera, hasta, pasar, prueba } from './navegador.mjs';

const REAL = !!process.env.FORJA_PRUEBA_CUENTAS;
const produccion = readFileSync('.github/workflows/pages.yml', 'utf8').match(/https:\/\/([a-z0-9]{20})\.supabase\.co/)[1];
if (/\/\/(www\.)?forjagym\.app/.test(WEB) || API.includes(produccion)) throw new Error('Esto apunta a producción: no se prueba ahí.');

let [uno, dos] = REAL ? JSON.parse(readFileSync(process.env.FORJA_PRUEBA_CUENTAS, 'utf8')) : [1, 2].map((n) => ({ correo: `entorno${n}@prueba.local`, clave: 'secreto-de-prueba-1' }));
if (!REAL) for (const x of [uno, dos]) await cuenta(x.correo);

const marca = Date.now().toString(36);
const comidas = async (d) => Object.values((await d.local())?.comida ?? {}).flat().map((x) => x.nombre);
const entrar = async (d, { correo, clave }) => {
  await d.preparar({});
  await d.ir();
  await d.ve(/Entra en tu cuenta/, 20000);
  await d.escribir('Email', correo);
  await d.escribir('Contraseña', clave);
  await d.clic('Entrar', -1);
  await d.ve(/Tu coach|Crea tu plan/, 20000);
  if (/Crea tu plan/.test(await d.texto())) { // la primera vez, la cuenta está vacía
    await d.escribir('Edad', '30'); await d.escribir('Altura (cm)', '175'); await d.escribir('Peso (kg)', '75');
    await d.clic('Crear mi plan', 0);
    await d.ve(/¿Con qué dificultad/);
    await d.clic('Crear mi plan', -1);
    await d.ve(/Tu coach/);
  }
};
// Lo que hace una persona al volver a la app: la página pasa a segundo plano y vuelve.
const volver = (d) => d.js(`(() => { for (const x of ['hidden', 'visible']) { Object.defineProperty(document, 'visibilityState', { value: x, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); } })()`);
const llega = async (d, f) => hasta(async () => { if (await f()) return true; await volver(d); await espera(1500); return false; }, 30000);

await pasar({
  'una cuenta en dos dispositivos': async () => {
    const [a, b, c] = [await dispositivo('a'), await dispositivo('b'), await dispositivo('c')];
    await entrar(a, uno);
    await a.apuntarComida(`Pera ${marca}`);
    await a.clic('Coach', -1);
    prueba('lo apuntado se guarda en la nube', await a.ve(/Datos guardados en la nube/, 20000));
    await entrar(b, uno);
    prueba('en otro dispositivo aparece al entrar', (await hasta(async () => (await comidas(b)).includes(`Pera ${marca}`), 20000)) !== null, await comidas(b));

    b.red('cortada');
    await b.apuntarComida(`Kiwi ${marca}`);
    await b.recargar();
    prueba('sin conexión se apunta, y sigue al volver a abrir', (await b.ve(/Tu coach/, 20000)) && (await comidas(b)).includes(`Kiwi ${marca}`));
    await a.apuntarComida(`Uva ${marca}`);
    await a.clic(`Quitar Pera ${marca}`, 0, true);
    await espera(4000);
    b.red('bien');
    prueba('al volver la conexión llega al otro dispositivo', (await llega(a, async () => (await comidas(a)).includes(`Kiwi ${marca}`))) !== null, await comidas(a));
    prueba('y trae lo apuntado allí', (await llega(b, async () => (await comidas(b)).includes(`Uva ${marca}`))) !== null, await comidas(b));
    prueba('lo borrado en uno no reaparece por el otro', (await llega(b, async () => !(await comidas(b)).includes(`Pera ${marca}`))) !== null && !(await comidas(a)).includes(`Pera ${marca}`));

    await entrar(c, dos);
    await espera(3000);
    prueba('otra cuenta no ve nada de esto', !(await comidas(c)).some((x) => x.includes(marca)));
    await c.clic('Arena', -1);
    if (await c.ve(/Elige tu apodo/, 5000)) await c.clic('Ahora no');
    await c.ve(/Esta semana llevas \d+ puntos/, 20000);
    await c.clic('👥 Amigos');
    prueba('Arena responde y da un código de amigo', await c.ve(/FORJA-[A-Z0-9]{6}/, 20000), (await c.texto()).slice(0, 300));

    await a.clic('Comida', -1);
    for (const x of ['Uva', 'Kiwi']) await a.clic(`Quitar ${x} ${marca}`, 0, true);
    await a.clic('Coach', -1);
    await a.ve(/Datos guardados en la nube/, 20000);
    prueba('y se deja como estaba', (await llega(b, async () => !(await comidas(b)).some((x) => x.includes(marca)))) !== null, await comidas(b));
    for (const d of [a, b, c]) { await d.clic('Coach', -1); await d.clic('Cerrar sesión', 0); }
    prueba('cerrar sesión vacía el dispositivo', (await a.ve(/Entra en tu cuenta/, 20000)) && !(await a.local())?.perfil);
  },
});
