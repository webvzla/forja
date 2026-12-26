// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Prueba LOCAL de extremo a extremo de usar FORJA con la sesión iniciada y SIN cobertura (o con una red que no contesta), pasada
// más de una hora desde la última vez (la sesión ha caducado y toca renovarla). Es lo normal en un gimnasio en un sótano.
// Antes la app enseñaba una rueda unos 25 segundos y después la pantalla de entrar, como si no hubiera cuenta.
// NO usa Supabase real ni cuentas reales. Se ejecuta con `npm run pruebas:web -- sin-cobertura`.
import { cuenta, dispositivo, escenario, espera, hasta, nube, pasar, prueba, sql } from './navegador.mjs';

const demo = await escenario('demo');
const comidas = (x) => JSON.stringify(x?.comida ?? {});
const enEntrar = async (d) => /Entra en tu cuenta/.test(await d.texto());

async function sinRed(nombre, red, i) {
  const d = await dispositivo(red);
  const s = await cuenta(`cobertura${i}@prueba.local`);
  await d.conSesion(s, demo, { caducada: true });
  d.red(red);
  await d.ir();
  const t = await hasta(async () => /Tu coach/.test(await d.texto()), 10000);
  prueba(`${nombre}: la app se abre con tus datos sin esperar a la nube (menos de 6 segundos, con la máquina cargada; antes, 25)`, t !== null && t < 6000, { ms: t, pantalla: (await d.texto()).slice(0, 120) });
  await d.apuntarComida('Tortilla sin red');
  prueba(`${nombre}: se puede apuntar una comida y queda guardada en el dispositivo`, comidas(await d.local()).includes('Tortilla sin red'));
  await espera(34000); // la renovación de la sesión se rinde a los 25-30 s: aquí es donde antes salía la pantalla de entrar
  prueba(`${nombre}: pasado medio minuto NO te echa a la pantalla de entrar`, !(await enEntrar(d)) && /Comida/.test(await d.texto()), (await d.texto()).slice(0, 150));
  await d.foto(`pasado-medio-minuto-${red}`);
  d.red('bien'); // el navegador no avisa de que ha vuelto: la app tiene que darse cuenta sola
  const sube = await hasta(async () => comidas(await nube(s.user.id)).includes('Tortilla sin red'), 30000); // lo normal son 4-6 s
  if (sube !== null) console.log(`    ${nombre}: subido ${Math.round(sube / 1000)} s después de volver la red`);
  prueba(`${nombre}: al volver la red se sube solo, sin tocar nada`, sube !== null);
  prueba(`${nombre}: la nube tiene también todos los entrenos`, (await nube(s.user.id))?.sesiones?.length === demo.sesiones.length);
}

await pasar({
  'sin cobertura': () => sinRed('sin cobertura', 'cortada', 1),
  'red que no contesta': () => sinRed('red que no contesta', 'muerta', 2),
  'red lenta': async () => {
    const d = await dispositivo('lenta');
    const s = await cuenta('cobertura3@prueba.local');
    await sql('insert into public.datos_usuario (user_id, datos, actualizado) values ($1, $2::jsonb, now())', [s.user.id, JSON.stringify({ ...demo, sesiones: [{ ...demo.sesiones[0], id: 'del-otro-movil', fecha: Date.now() - 7200000 }, ...demo.sesiones] })]);
    await d.conSesion(s, demo, { caducada: true });
    d.red('lenta');
    await d.ir();
    await d.ve(/Tu coach/);
    await d.apuntarComida('Tortilla sin red');
    prueba('red lenta: la comida se apunta antes de que conteste la nube', comidas(await d.local()).includes('Tortilla sin red') && !(await d.local()).sesiones.some((x) => x.id === 'del-otro-movil'));
    d.red('bien');
    const dos = (l) => l?.sesiones.some((x) => x.id === 'del-otro-movil') && comidas(l).includes('Tortilla sin red');
    prueba('red lenta: después están las dos cosas, tu comida y el entreno del otro móvil', (await hasta(async () => dos(await d.local()), 30000)) !== null);
    prueba('red lenta: y en la nube también', (await hasta(async () => dos(await nube(s.user.id)), 30000)) !== null);
  },
  'sesión anulada': async () => {
    const d = await dispositivo('anulada');
    const s = await cuenta('cobertura4@prueba.local');
    await d.conSesion({ ...s, refresh_token: 'ya-no-vale' }, demo, { caducada: true });
    await d.ir();
    prueba('sesión anulada de verdad (p. ej. cuenta borrada): ahí SÍ pide entrar otra vez', (await hasta(() => enEntrar(d), 20000)) !== null, (await d.texto()).slice(0, 150));
    prueba('sesión anulada: los datos del dispositivo siguen en él', (await d.local()).sesiones.length === demo.sesiones.length);
  },
}, { aLaVez: 4 });
