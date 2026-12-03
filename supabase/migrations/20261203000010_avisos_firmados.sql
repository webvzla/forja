-- © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
-- Migración 10 · AVISOS FIRMADOS (HMAC) en lugar de secreto fijo. Probada en forja-dev y aplicada en producción el 3-dic-2026
-- (en dos pasos: verificación y luego disparador; ver docs/OPINIONES-AVISOS-Y-CAPTURAS.md).
-- Qué cambia:
--  1) privado.avisar_opinion() deja de enviar el secreto en la cabecera `x-forja-aviso`. Envía `x-forja-hora` (segundos Unix) y
--     `x-forja-firma` = HMAC-SHA256(secreto, hora || '.' || cuerpo). El secreto se queda en Vault y NUNCA pasa por la cola de pg_net.
--  2) public.aviso_verificar(hora, firma, cuerpo): la llama la Edge Function. Comprueba la firma con el secreto de Vault, rechaza avisos
--     de más de 5 minutos y CONSUME cada opinión una sola vez (privado.avisos_consumidos): un aviso capturado no se puede reutilizar.
--     La Edge Function ya no necesita conocer el secreto.
-- Requiere: pgcrypto (extensions.hmac, extensions.digest) y Vault, ya presentes en FORJA.
begin;

create table if not exists privado.avisos_consumidos (
  opinion_id uuid primary key,
  hora bigint not null,
  consumido_en timestamptz not null default now()
);
revoke all on privado.avisos_consumidos from public, anon, authenticated;

create or replace function privado.avisar_opinion() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secreto text; v_cuerpo jsonb; v_hora bigint;
begin
  begin
    select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'aviso_opiniones_url';
    select s.decrypted_secret into v_secreto from vault.decrypted_secrets s where s.name = 'aviso_opiniones_secreto';
    if v_url is not null and v_secreto is not null then
      v_hora := extract(epoch from clock_timestamp())::bigint;
      v_cuerpo := jsonb_build_object('id', new.id, 'tipo', new.tipo, 'version', new.version, 'con_adjunto', new.adjunto is not null,
                                     'creado', new.creado, 'tabla', 'public.beta_opiniones'::regclass::oid::int);
      perform net.http_post(
        url := v_url,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-forja-hora', v_hora::text,
                                      'x-forja-firma', encode(extensions.hmac(v_hora::text || '.' || v_cuerpo::text, v_secreto, 'sha256'), 'hex')),
        body := v_cuerpo,
        timeout_milliseconds := 5000);
    end if;
  exception when others then null;
  end;
  return new;
end $$;

create or replace function public.aviso_verificar(p_hora bigint, p_firma text, p_cuerpo text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare v_secreto text; v_esperada text; v_id uuid; v_ahora bigint := extract(epoch from clock_timestamp())::bigint;
begin
  if p_hora is null or p_firma is null or p_cuerpo is null or length(p_cuerpo) > 2048 or p_firma !~ '^[0-9a-f]{64}$' then return false; end if;
  if abs(v_ahora - p_hora) > 300 then return false; end if;                       -- ventana de 5 minutos
  select s.decrypted_secret into v_secreto from vault.decrypted_secrets s where s.name = 'aviso_opiniones_secreto';
  if v_secreto is null or length(v_secreto) < 32 then return false; end if;
  v_esperada := encode(extensions.hmac(p_hora::text || '.' || p_cuerpo, v_secreto, 'sha256'), 'hex');
  -- comparación a ciegas (doble resumen): no filtra por tiempos cuántos caracteres coinciden
  if extensions.digest(v_esperada, 'sha256') <> extensions.digest(p_firma, 'sha256') then return false; end if;
  begin v_id := (p_cuerpo::jsonb ->> 'id')::uuid; exception when others then return false; end;
  if v_id is null or not exists (select 1 from public.beta_opiniones o where o.id = v_id) then return false; end if;
  insert into privado.avisos_consumidos (opinion_id, hora) values (v_id, p_hora) on conflict do nothing;
  if not found then return false; end if;                                          -- ya consumido: reutilización rechazada
  delete from privado.avisos_consumidos where consumido_en < now() - interval '30 days';
  return true;
end $$;
revoke all on function public.aviso_verificar(bigint, text, text) from public, anon, authenticated;
grant execute on function public.aviso_verificar(bigint, text, text) to anon;

commit;
