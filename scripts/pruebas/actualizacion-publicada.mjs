// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// ¿Qué le pasará a quien ya usa FORJA cuando se publique la versión nueva? Descarga los archivos EXACTOS que hay hoy en forjagym.app (solo
// lectura), los sirve aquí con el Worker del entorno de pruebas (worker.js de verdad), los usa con datos y cambia a la compilación nueva
// como lo hace publicar.mjs: cambiando ACTUAL. También comprueba la vuelta atrás. No entra en ninguna cuenta ni habla con ninguna nube.
//   npm run pruebas:actualizacion              compila el código actual y lo prueba
//   npm run pruebas:actualizacion -- <carpeta> usa una compilación ya hecha
import { execFileSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';

const RAIZ = resolve(import.meta.dirname, '../..');
const SALIDA = join(RAIZ, 'dist-pruebas/actualizacion');
const PUBLICADA = 'https://forjagym.app/';
const dada = process.argv[2];
rmSync(SALIDA, { recursive: true, force: true });
mkdirSync(SALIDA, { recursive: true });
process.argv[2] = SALIDA; // navegador.mjs deja ahí los perfiles y las capturas

// --- La publicada, en memoria ---
const bajar = async (ruta) => { const r = await fetch(PUBLICADA + ruta, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${ruta}: ${r.status}`); return Buffer.from(await r.arrayBuffer()); };
const vieja = new Map([['sw.js', await bajar('sw.js')], ['version.json', await bajar('version.json')]]);
const lista = JSON.parse(vieja.get('sw.js').toString().match(/const ARCHIVOS = (\[.*?\]);/s)[1]).map((x) => x.slice(2)).filter(Boolean);
await Promise.all(Array.from({ length: 8 }, async () => { for (let f = lista.pop(); f; f = lista.pop()) vieja.set(f, await bajar(f)); }));

// --- La nueva ---
const carpeta = dada ? resolve(dada) : join(RAIZ, 'dist-pruebas/web-actualizacion');
if (!dada) {
  // Con cuentas activadas, como la de verdad, pero hacia una dirección que no existe: así la pantalla de entrada es la misma.
  const env = { ...process.env, EXPO_NO_TELEMETRY: '1', EXPO_PUBLIC_SUPABASE_URL: `https://${'a'.repeat(20)}.supabase.co`, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_de_mentira', EXPO_PUBLIC_CAPTCHA_SITEKEY: '' };
  rmSync(carpeta, { recursive: true, force: true });
  execFileSync(process.execPath, ['node_modules/expo/bin/cli', 'export', '-p', 'web', '--output-dir', carpeta], { cwd: RAIZ, env, stdio: ['ignore', 'ignore', 'inherit'] });
  execFileSync(process.execPath, ['scripts/pwa.mjs', carpeta], { cwd: RAIZ, env, stdio: 'ignore' });
}
const version = (b) => JSON.parse(b.toString()).version;
const [V1, V2] = [version(vieja.get('version.json')), version(readFileSync(join(carpeta, 'version.json')))];
// --- La siguiente a la nueva: los mismos archivos con otro número y otros nombres, para ver que la nueva se actualiza SOLA ---
const V3 = V2.replace(/\d+$/, (n) => Number(n) + 1);
const huellaJs = readFileSync(join(carpeta, 'index.html'), 'utf8').match(/index-([0-9a-f]{32})\.js/)[1];
const OTRA = '0'.repeat(32);
const siguiente = (f) => {
  const ruta = join(carpeta, f.replace(OTRA, huellaJs));
  if (!existsSync(ruta)) return null;
  if (!/\.(js|html|json)$/.test(f)) return readFileSync(ruta);
  return readFileSync(ruta, 'utf8').replaceAll(huellaJs, OTRA).replaceAll(V2, V3).replace(/const CACHE = "forja-[0-9a-f]+"/, 'const CACHE = "forja-siguiente"');
};
console.log(`publicada ${V1} (${vieja.size} archivos) → nueva ${V2}`);

// --- El Worker de verdad, con GitHub y KV de mentira ---
let actual = 'version-publicada', caido = false, colgado = false;
const deVerdad = globalThis.fetch;
globalThis.fetch = async (u, op) => {
  const s = String(u instanceof Request ? u.url : u);
  if (!s.startsWith('https://raw.githubusercontent.com/')) return deVerdad(u, op);
  const ruta = s.split('/web-pruebas/')[1].split('?')[0];
  if (ruta === 'ACTUAL') return new Response(actual);
  const [id, ...resto] = ruta.split('/');
  const f = resto.join('/');
  const datos = id === 'version-publicada' ? vieja.get(f) : id === 'version-siguiente' ? siguiente(f) : existsSync(join(carpeta, f)) ? readFileSync(join(carpeta, f)) : null;
  return datos ? new Response(datos) : new Response('', { status: 404 });
};
const cargarWorker = async () => (await import(`data:text/javascript;base64,${Buffer.from(`${readFileSync(join(RAIZ, 'scripts/entorno-pruebas/worker.js'), 'utf8')}\n//${Math.random()}`).toString('base64')}`)).default;
let worker = await cargarWorker(); // recordaría ACTUAL 30 s: al publicar se carga de nuevo, como en una máquina distinta de Cloudflare
const guardado = new Map();
const env = { WEB: { get: async (k) => guardado.get(k) ?? null, put: async (k, v) => void guardado.set(k, v) } };
const servidor = createServer(async (q, r) => {
  if (caido) return q.socket.destroy();
  if (colgado) return; // cobertura mala: la petición sale y no contesta nadie
  const x = await worker.fetch(new Request(`http://pruebas.local${q.url}`, { headers: q.headers['if-none-match'] ? { 'if-none-match': q.headers['if-none-match'] } : {} }), env, { waitUntil: () => {} });
  const cab = Object.fromEntries(x.headers); delete cab['strict-transport-security']; // aquí se sirve por http
  r.writeHead(x.status, cab); r.end(Buffer.from(await x.arrayBuffer()));
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
process.env.FORJA_PRUEBA_WEB = `http://127.0.0.1:${servidor.address().port}`;
const { dispositivo, espera, hasta, pasar, prueba } = await import('./navegador.mjs');
const { escenarios } = await import('./escenarios.mjs');
const { compararVersiones } = await import('../../src/version.ts');
const publicar = async (id) => { actual = id; worker = await cargarWorker(); };

const CAMPOS = ['perfil', 'rutinas', 'sesiones', 'comida', 'pesos', 'despensa', 'agua', 'activo', 'ajustes'];
const distintos = (a, b, campos = CAMPOS) => campos.filter((k) => JSON.stringify(a?.[k]) !== JSON.stringify(b?.[k]));
const versionEnPantalla = (d) => d.js(`caches.keys().then((k) => k.filter((x) => x.startsWith('forja-')).join())`);

const datos = escenarios.demo(); // inventados: varias semanas de entrenos, comida, pesos y despensa

await pasar({
  actualizar: async () => {
    const d = await dispositivo('persona');
    await d.preparar({ 'mi-gym:v1': datos, 'mi-gym:sin-cuenta': '1' }); // eligió «Usar sin cuenta (solo en este móvil)»
    await d.ir();
    const abre = await d.ve(/coach/i, 15000);
    if (!abre) await d.foto('no-abre');
    prueba(`la publicada (${V1}) abre con sus datos`, abre, `${await d.js('location.href')} · ${(await d.texto()).slice(0, 300)}`);
    await espera(2500); // que termine de guardar la copia sin conexión y de ordenar los datos
    const cache1 = await versionEnPantalla(d); const antes = await d.local();
    await publicar('version-nueva');
    await d.js(`document.dispatchEvent(new Event('visibilitychange'))`); // como volver a la app
    // Hasta la beta.2 sale un aviso con su botón; desde la beta.3 se actualiza sola.
    const sola = compararVersiones(V1, '1.0.0-beta.3') >= 0;
    if (!sola) {
      prueba('avisa de que hay una versión nueva', await d.ve(/versión nueva/i, 8000));
      await d.clic('Actualizar');
    }
    const t = await hasta(async () => (await versionEnPantalla(d)) !== cache1 && /Tu coach/.test(await d.texto()), 20000);
    prueba(`${sola ? 'se actualiza sola' : 'al tocar «Actualizar» se ve'} la ${V2} sin más pasos`, t !== null, (await d.texto()).slice(0, 200));
    await espera(2000);
    const despues = await d.local();
    prueba('entrenos, rutinas, comida, pesos y ajustes siguen exactamente igual', distintos(antes, despues).length === 0, distintos(antes, despues));
    prueba('ningún dato bueno se aparta como dañado', (await d.guardado('mi-gym:v1:danado')) === null);
    prueba('no queda la copia antigua ocupando sitio', !(await versionEnPantalla(d)).includes(','));
    await d.foto('tras-actualizar');
    caido = true; servidor.closeAllConnections();
    await d.recargar();
    prueba('sin conexión, la nueva abre igual', await d.ve(/Tu coach/, 10000));
    caido = false; colgado = true;
    await d.js('window.deAntes = true'); // la página de antes sigue a la vista mientras se espera: no cuenta
    void d.recargar();
    const abierta = async () => { for (const t0 = Date.now(); Date.now() - t0 < 10000; await espera(200)) if (await d.js(`!window.deAntes && /Tu coach/.test(document.body?.innerText ?? '')`)) return true; return false; };
    prueba('con una red que no contesta, abre la copia guardada en pocos segundos', await Promise.race([abierta(), espera(10500).then(() => false)]));
    colgado = false; servidor.closeAllConnections();
    await d.apuntarComida('Prueba de la nueva');
    await espera(800);
    const conNueva = await d.local();
    await d.js('window.deAntes = true');
    await publicar('version-siguiente');
    await d.js(`document.dispatchEvent(new Event('visibilitychange'))`);
    prueba(`la ${V2} se actualiza SOLA a la ${V3} al volver a la app, y lo dice`, await d.ve(/FORJA se ha actualizado/, 15000) && !(await d.js('window.deAntes === true')) && !/versión nueva de FORJA/.test(await d.texto()), (await d.texto()).slice(0, 200));
    prueba('sin perder nada', distintos(conNueva, await d.local()).length === 0, distintos(conNueva, await d.local()));
    await espera(2500);
    prueba('la copia sin conexión también es la siguiente', (await versionEnPantalla(d)) === 'forja-siguiente', await versionEnPantalla(d));
    await publicar('version-publicada'); // vuelta atrás: hay que poder volver a la anterior sin perder lo hecho con la nueva
    await espera(300);
    for (let i = 0; i < 4 && !(await versionEnPantalla(d)).includes(cache1); i++) { await d.recargar(); await espera(3000); }
    await d.recargar();
    prueba(`si hay que volver a la ${V1}, abre con lo apuntado en la ${V2}`, (await d.ve(/coach/i, 10000)) && JSON.stringify(await d.local()).includes('Prueba de la nueva'));
    prueba('y conserva los entrenos', JSON.stringify((await d.local()).sesiones.map((s) => s.id)) === JSON.stringify(conNueva.sesiones.map((s) => s.id)));
    prueba('no ha hablado con ninguna nube', (await d.js(`performance.getEntriesByType('resource').filter((x) => x.name.includes('supabase')).length`)) === 0);
  },
});
