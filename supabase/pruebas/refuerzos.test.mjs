// Pruebas de la migración 11 (refuerzos de Arena y de las capturas) en un Postgres en memoria con las migraciones reales.
// Uso: node supabase/pruebas/refuerzos.test.mjs
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { baseDeDatos, como } from './sql.test.mjs';

let ok = 0, fallos = 0;
async function prueba(nombre, f) {
  try { await f(); ok++; console.log('  ✓', nombre); } catch (e) { fallos++; console.log('  ✗', nombre, '\n     ', e?.message ?? e); }
}
const igual = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} esperado ${JSON.stringify(b)} y fue ${JSON.stringify(a)}`); };
async function falla(p, patron) {
  try { await p; } catch (e) { if (!patron.test(e.message)) throw new Error('falló con otro error: ' + e.message); return; }
  throw new Error('debía fallar y no falló');
}

const db = await baseDeDatos();
const crear = async (n = randomUUID()) => (await db.query(`insert into auth.users (email) values ($1) returning id`, [`${n}-${randomUUID()}@x.test`])).rows[0].id;
const rpc = (u, s, p) => como(db, u, s, p);
const uno = async (s, p) => Object.values((await db.query(s, p)).rows[0])[0];
const codigo = (u) => uno(`select codigo from public.perfiles where id = $1`, [u]);
const amigos = async (a, b) => { await rpc(a, `select public.solicitar_amistad(p_codigo => $1)`, [await codigo(b)]); await rpc(b, `select public.responder_amistad($1, true)`, [a]); };
const apodo = (u, a) => rpc(u, `select public.actualizar_perfil(p_apodo => $1) as p`, [a]);

console.log('Solicitudes de amistad');
await prueba('un código que no existe contesta 404 «perfil no encontrado» y gasta intento: tras 20, ni siquiera uno bueno entra', async () => {
  const [eva, ben] = [await crear(), await crear()];
  const r = await db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: eva, role: 'authenticated' })]);
    await tx.exec('set local role authenticated');
    return (await tx.query(`with s as materialized (select public.solicitar_amistad(p_codigo => 'FORJA-ZZZZZZ') as r) select s.r, current_setting('response.status', true) as estado from s`)).rows[0];
  });
  igual([r.r, r.estado], ['perfil no encontrado', '404']);
  for (let i = 0; i < 19; i++) await rpc(eva, `select public.solicitar_amistad(p_codigo => $1)`, [`FORJA-ZZ${1000 + i}`]);
  igual(await uno(`select count(*)::int from privado.uso where user_id = $1 and accion = 'solicitud'`, [eva]), 20);
  await falla(rpc(eva, `select public.solicitar_amistad(p_codigo => 'FORJA-ZZZZZZ')`), /demasiadas peticiones/);
  await falla(rpc(eva, `select public.solicitar_amistad(p_codigo => $1)`, [await codigo(ben)]), /demasiadas peticiones/);
});
await prueba('mi propio código o el de quien me ha bloqueado contestan lo mismo que uno inexistente, y no crean nada', async () => {
  const [a, b] = [await crear(), await crear()];
  await rpc(b, `select public.bloquear($1)`, [a]);
  for (const c of [await codigo(a), await codigo(b)]) igual((await rpc(a, `select public.solicitar_amistad(p_codigo => $1) as r`, [c]))[0].r, 'perfil no encontrado');
  igual(await uno(`select count(*)::int from public.amistades where de = $1 or para = $1`, [a]), 0);
});
await prueba('por identificador se sigue rechazando con error; un código bueno sigue funcionando', async () => {
  const [a, b] = [await crear(), await crear()];
  await falla(rpc(a, `select public.solicitar_amistad(p_id => $1)`, [randomUUID()]), /no encontrado/);
  igual((await rpc(a, `select public.solicitar_amistad(p_codigo => $1) as r`, [` ${(await codigo(b)).toLowerCase()} `]))[0].r, 'enviada');
  igual((await rpc(b, `select public.solicitar_amistad(p_codigo => $1) as r`, [await codigo(a)]))[0].r, 'amigo');
});

console.log('Retos');
const retoViejo = async (creador, invitado, dias = 8) => {
  const id = await uno(`insert into public.retos (creador, nombre, modo, dias, objetivo, meta, inicio) values ($1, 'Viejo', 'grupal', 7, 'entrenos', 2, current_date - $2::int) returning id`, [creador, dias]);
  await db.query(`insert into public.participantes_reto values ($1, $2, 'aceptado'), ($1, $3, 'invitado')`, [id, creador, invitado]);
  return id;
};
await prueba('no se puede aceptar un reto terminado ni ganar puntos con él; rechazarlo sí', async () => {
  const [ana, eva] = [await crear(), await crear()];
  for (let i = 0; i < 4; i++) await db.query(`insert into public.actividad (user_id, id, dia, minutos, series) values ($1, $2, current_date - 8 + $3::int, 40, 10)`, [ana, `g${i}`, i]);
  const [uno1, dos] = [await retoViejo(ana, eva), await retoViejo(ana, eva)];
  const puntos = async () => (await rpc(eva, `select sum(puntos)::int as p from (select puntos from public.ranking('semana', 'puntos', 0) where yo union all select puntos from public.ranking('semana', 'puntos', 1) where yo) x`))[0].p;
  const antes = await puntos();
  igual((await rpc(eva, `select public.mis_retos() as r`))[0].r, [], 'la invitación caducada ya no se enseña');
  await falla(rpc(eva, `select public.responder_reto($1, true)`, [uno1]), /el reto ya terminó/);
  igual(await puntos(), antes);
  igual((await rpc(eva, `select public.responder_reto($1, false) as r`, [dos]))[0].r, true);
  igual((await rpc(ana, `select public.mis_retos() as r`))[0].r.length, 2, 'quien participó lo sigue viendo');
});
await prueba('el último día todavía se puede aceptar', async () => {
  const [ana, eva] = [await crear(), await crear()];
  const id = await retoViejo(ana, eva, 6);
  igual((await rpc(eva, `select public.mis_retos() as r`))[0].r[0].dias_restantes, 1);
  igual((await rpc(eva, `select public.responder_reto($1, true) as r`, [id]))[0].r, true);
});
await prueba('«Participante» no lleva su identificador; al unirse aparece con su apodo; amigos y uno mismo, como siempre', async () => {
  const [x1, x2, x3, x4] = [await crear(), await crear(), await crear(), await crear()];
  await apodo(x1, 'Uno'); await apodo(x2, 'Dos'); await apodo(x3, 'Tres'); await apodo(x4, 'Cuatro');
  for (const x of [x2, x3, x4]) await amigos(x1, x);
  await rpc(x1, `select public.crear_reto('Grupo', 'individual', 7, 'entrenos', 3, array[$1, $2, $3]::uuid[])`, [x2, x3, x4]);
  const ver = async (u) => (await rpc(u, `select public.mis_retos() as r`))[0].r[0];
  const v = await ver(x2);
  igual(v.participantes.map((p) => p.apodo), ['Dos', 'Uno', 'Participante', 'Participante']);
  igual(v.participantes.map((p) => p.id), [x2, x1, 'participante-1', 'participante-2']);
  if (JSON.stringify(v).includes(x3) || JSON.stringify(v).includes(x4)) throw new Error('la respuesta lleva el identificador de alguien anónimo');
  await rpc(x3, `select public.responder_reto($1, true)`, [v.id]);
  igual((await ver(x2)).participantes.map((p) => p.apodo), ['Dos', 'Tres', 'Uno', 'Participante']);
  await rpc(x3, `select public.actualizar_perfil(p_visible => 'nadie')`);
  if (JSON.stringify(await ver(x2)).includes(x3)) throw new Error('alguien invisible sigue llevando su identificador');
  igual((await ver(x1)).participantes.find((p) => p.id === x3)?.apodo, 'Tres', 'su amiga sí le ve');
});

console.log('Apodos');
await prueba('no se admiten imitaciones de FORJA o de su equipo', async () => {
  const u = await crear();
  for (const a of ['FORJA', 'Mi Forja', 'FОRJA', 'FORЈA', 'F0RJA', 'F.O.R.J.A', 'F O R J A', 'Equipo F-O-R-J-A', 'FOR JA', 'Fòrjá', 'ＦＯＲＪＡ', 'Sоporte', 'S0porte', 'Soporte 2',
    'Аdmin', 'Adm1n', 'admln', 'A.D.M.I.N', 'Oficiаl', 'OficiaI', 'Of1c1al', 'Mοderador', 'St4ff', 'Suppоrt', 'ꜰᴏʀᴊᴀ', 'fогja']) {
    await falla(apodo(u, a), /apodo no válido/).catch((e) => { throw new Error(`«${a}»: ${e.message}`); });
  }
});
await prueba('los apodos normales siguen valiendo, también con tildes, números, separadores u otros alfabetos', async () => {
  const u = await crear();
  for (const a of ['Ana', 'Eva Núñez', 'José_92', 'For Jaime', 'Ana D. Min', 'J.R.', 'Flor Jara', 'Iñaki 2.0', 'Стас', 'Νίκος', 'Zoë', 'El 7', 'Sofía Olmo', 'Atleta-3F4B', 'Mr. Oficio', '1000 kg', 'Staford']) {
    const [r] = await apodo(u, a).catch((e) => { throw new Error(`«${a}»: ${e.message}`); });
    igual(r.p.apodo, a);
  }
});

console.log('Topes');
await prueba('marcas: 1.000 ejercicios por persona; después se ignoran los nuevos, los de siempre siguen y el entreno se guarda', async () => {
  const u = await crear();
  await db.query(`insert into public.marcas (user_id, ejercicio, kg) select $1, 'e' || i, 50 from generate_series(1, 999) i`, [u]);
  const [r] = await rpc(u, `select public.registrar_entreno('t', current_date, 50, 15, false, '[{"e":"nuevo 1","kg":10},{"e":"nuevo 2","kg":10},{"e":"e5","kg":55}]') as r`);
  igual([r.r.nuevo, r.r.records], [true, 1]);
  igual(await uno(`select count(*)::int from public.marcas where user_id = $1`, [u]), 1000);
  igual(Number(await uno(`select kg from public.marcas where user_id = $1 and ejercicio = 'e5'`, [u])), 55);
});
await prueba('entrenos: 20 por día como mucho, aunque se repartan en horas distintas; otro día sí', async () => {
  const u = await crear();
  await db.query(`insert into public.actividad (user_id, id, dia, minutos, series, creado) select $1, 'v' || i, current_date, 40, 10, now() - interval '3 hours' from generate_series(1, 20) i`, [u]);
  await falla(rpc(u, `select public.registrar_entreno('mas', current_date, 40, 10)`), /demasiados entrenos/);
  igual((await rpc(u, `select public.registrar_entreno('ayer', current_date - 1, 40, 10) as r`))[0].r.nuevo, true);
  igual((await rpc(u, `select public.registrar_entreno('v1', current_date, 40, 10) as r`))[0].r.nuevo, false, 'reenviar uno ya guardado');
});

console.log('Capturas');
const subir = (u, n) => rpc(u, `insert into storage.objects (bucket_id, name, owner_id) values ('opiniones-adjuntos', $1, $2)`, [n, u]);
await prueba('cada persona ve y borra solo sus capturas; las ajenas y las de otros almacenes, no', async () => {
  const [a, b] = [await crear(), await crear()];
  const [ca, cb] = [`${a}/${randomUUID()}.png`, `${b}/${randomUUID()}.png`];
  await subir(a, ca); await subir(b, cb);
  await db.query(`insert into storage.buckets (id, name) values ('otro', 'otro') on conflict do nothing`);
  await db.query(`insert into storage.objects (bucket_id, name) values ('otro', $1)`, [`${a}/x.png`]);
  igual((await rpc(a, `select name from storage.objects`)).map((x) => x.name), [ca]);
  igual((await rpc(a, `delete from storage.objects where name = $1 returning name`, [cb])).length, 0);
  igual((await rpc(a, `update storage.objects set name = name || 'x' returning name`)).length, 0, 'cambiar');
  igual((await rpc(null, `select name from storage.objects`)).length, 0, 'sin sesión');
  igual((await rpc(a, `delete from storage.objects returning name`)).map((x) => x.name), [ca]);
  igual(await uno(`select count(*)::int from storage.objects where name = any($1)`, [[cb, `${a}/x.png`]]), 2);
});
await prueba('con la cuenta ya borrada, su sesión no puede subir más capturas', async () => {
  const u = await crear();
  await subir(u, `${u}/${randomUUID()}.png`);
  await rpc(u, `delete from storage.objects`);
  await rpc(u, `select public.borrar_mi_cuenta()`);
  await falla(subir(u, `${u}/${randomUUID()}.png`), /row-level security/);
  igual(await uno(`select count(*)::int from storage.objects where name like $1`, [`${u}/%`]), 0);
});

console.log('Migración');
await prueba('se puede aplicar otra vez y deja los mismos permisos: nada para anónimos ni en el esquema privado', async () => {
  const carpeta = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
  const archivo = readdirSync(carpeta).find((f) => /^\d+11_/.test(f)) ?? (() => { throw new Error('no está la migración 11'); })();
  const foto = async () => (await db.query(`select n.nspname || '.' || p.oid::regprocedure::text as f, p.prosecdef, p.proconfig, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as con
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'privado') order by 1`)).rows;
  const antes = await foto();
  await db.exec(readFileSync(join(carpeta, archivo), 'utf8'));
  igual(await foto(), antes);
  igual(antes.filter((x) => x.anon).map((x) => x.f), ['public.aviso_verificar(bigint,text,text)']);
  igual(antes.filter((x) => x.f.startsWith('privado.') && x.con), []);
  igual(antes.filter((x) => x.prosecdef && !(x.proconfig ?? []).includes('search_path=""')), []);
});

console.log(`\n${ok} correctas, ${fallos} fallos`);
process.exit(fallos ? 1 : 0);
