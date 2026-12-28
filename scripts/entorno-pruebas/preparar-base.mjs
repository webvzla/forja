// © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
// Escribe UN archivo SQL para dejar lista la base de PRUEBAS (forja-dev): comprueba que no es la de producción, aplica las migraciones que
// se indiquen y crea (o renueva) las cuentas de prueba ya confirmadas, con claves nuevas al azar. Se pega en Supabase → SQL Editor.
//   node scripts/entorno-pruebas/preparar-base.mjs <carpeta de salida, FUERA del repositorio> [migracion.sql …]
// Deja dos archivos: base-de-pruebas.sql y cuentas-de-prueba.json (correos y claves). Ninguno debe subirse a GitHub.
import { randomInt } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';

const RAIZ = resolve(import.meta.dirname, '../..');
const [salida, ...migraciones] = process.argv.slice(2);
if (!salida || !relative(RAIZ, resolve(salida)).startsWith('..')) throw new Error('Indica una carpeta de salida FUERA del repositorio: es público y aquí van claves.');
const REF_PRODUCCION = readFileSync(join(RAIZ, '.github/workflows/pages.yml'), 'utf8').match(/https:\/\/([a-z0-9]{20})\.supabase\.co/)[1];
const LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789'; // sin l/1/i/o/0: se escriben a mano en un móvil
const trozo = (n) => Array.from({ length: n }, () => LETRAS[randomInt(LETRAS.length)]).join('');
const cuentas = [1, 2].map((n) => ({ correo: `prueba${n}@forja.invalid`, clave: `${trozo(4)}-${trozo(4)}-${trozo(4)}` })); // .invalid no existe: nunca sale un correo

const sql = `-- BASE DE PRUEBAS de FORJA. Pegar entero en Supabase → proyecto forja-dev → SQL Editor → Run. NUNCA en forja-prod.
-- Si algo falla no se aplica nada a medias en ese paso, y se puede volver a ejecutar.
do $guarda$
declare v_url text;
begin
  select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'aviso_opiniones_url';
  if v_url like '%${REF_PRODUCCION}%' then raise exception 'PARADO: esto es la base de PRODUCCIÓN. No se ha cambiado nada.'; end if;
  if (select count(*) from auth.users) > 12 then raise exception 'PARADO: hay más cuentas de las que debería tener la base de pruebas. No se ha cambiado nada.'; end if;
  if to_regprocedure('public.aviso_verificar(bigint,text,text)') is null then raise exception 'PARADO: a esta base le faltan migraciones anteriores (1 a 10). No se ha cambiado nada.'; end if;
end $guarda$;
${migraciones.map((m) => `\n-- ===== ${basename(m)} =====\n${readFileSync(m, 'utf8').trim()}\n`).join('')}
-- ===== Cuentas de prueba =====
do $cuentas$
declare c record; v_id uuid;
begin
  for c in select * from (values ${cuentas.map((x) => `('${x.correo}', '${x.clave}')`).join(', ')}) as t(correo, clave) loop
    select id into v_id from auth.users where email = c.correo;
    if v_id is null then
      v_id := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                              created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
      values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', c.correo, extensions.crypt(c.clave, extensions.gen_salt('bf', 10)), now(),
              '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
      insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', c.correo, 'email_verified', true), 'email', now(), now(), now());
    else
      update auth.users set encrypted_password = extensions.crypt(c.clave, extensions.gen_salt('bf', 10)), email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where id = v_id;
    end if;
  end loop;
end $cuentas$;

select 'LISTO' as resultado, (select count(*) from auth.users where email like 'prueba_@forja.invalid' and email_confirmed_at is not null) as cuentas_de_prueba,
       (select count(*) from public.perfiles p join auth.users u on u.id = p.id where u.email like 'prueba_@forja.invalid') as con_perfil;
`;
mkdirSync(salida, { recursive: true });
writeFileSync(join(salida, 'base-de-pruebas.sql'), sql);
writeFileSync(join(salida, 'cuentas-de-prueba.json'), JSON.stringify(cuentas, null, 2) + '\n', { mode: 0o600 });
console.log(`✓ ${join(salida, 'base-de-pruebas.sql')} (${migraciones.length} migraciones y ${cuentas.length} cuentas)`);
