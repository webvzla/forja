-- © 2026 FORJA · Licencia: ver LICENSE y NOTICE.md.
-- FORJA · migración 11: refuerzos de Arena y de las capturas de opiniones.
--   1) Los límites de uso cuentan bien aunque lleguen varias peticiones a la vez.
--   2) Un código de amigo que no existe también gasta intento.
--   3) No se puede aceptar un reto que ya ha terminado (y su invitación deja de aparecer).
--   4) En un reto, quien sale como «Participante» no lleva su identificador real.
--   5) Los apodos que imitan a FORJA o a su equipo con letras parecidas, números o separadores no se admiten.
--   6) Tope de marcas guardadas por persona y de entrenos por día.
--   7) Cada persona puede ver y borrar SUS capturas (la app las borra antes de borrar la cuenta), y una cuenta borrada no puede subir más.
-- Solo reemplaza funciones y añade dos políticas: no cambia tablas ni borra datos. No cambia el nombre, los parámetros ni el tipo de
-- ninguna función pública, así que sirve igual para la web 1.0.0-beta.1 y para la 1.0.0-beta.2. Se puede ejecutar más de una vez.

begin;

-- ---------------------------------------------------------------------------
-- Turnos: las peticiones de una misma persona para una misma acción pasan de una en una (el turno se suelta al acabar la transacción)
-- ---------------------------------------------------------------------------
create or replace function privado.turno(p_accion text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(privado.yo()::text || ':' || p_accion, 0));
end $$;

-- Turno sobre la lista de amigos de dos personas. Siempre en el mismo orden, para que dos peticiones cruzadas no se bloqueen entre sí.
create or replace function privado.turno_amigos(a uuid, b uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(least(a, b)::text || ':amigos', 0));
  perform pg_advisory_xact_lock(hashtextextended(greatest(a, b)::text || ':amigos', 0));
end $$;

create or replace function privado.limitar(p_accion text, p_maximo int, p_ventana interval)
returns void
language plpgsql
set search_path = ''
as $$
declare yo uuid := privado.yo();
begin
  perform privado.turno(p_accion);
  if (select count(*) from privado.uso u where u.user_id = yo and u.accion = p_accion and u.momento > now() - p_ventana) >= p_maximo then
    raise exception 'demasiadas peticiones, espera un poco' using errcode = '54000';
  end if;
  insert into privado.uso (user_id, accion) values (yo, p_accion);
  -- limpieza ligera de lo antiguo del propio usuario (nunca de otros)
  if random() < 0.05 then
    delete from privado.uso u where u.user_id = yo and u.momento < now() - interval '2 days';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Solicitudes de amistad
-- ---------------------------------------------------------------------------
create or replace function public.solicitar_amistad(p_codigo text default null, p_id uuid default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := privado.yo();
  otro uuid;
  fila public.amistades;
begin
  perform privado.limitar('solicitud', 20, interval '1 hour');
  if p_codigo is not null then
    select id into otro from public.perfiles where codigo = upper(btrim(p_codigo));
  elsif p_id is not null then
    select id into otro from public.perfiles where id = p_id and visible <> 'nadie';
  end if;
  if otro is null or otro = yo or privado.bloqueado(yo, otro) then
    if p_codigo is not null then
      -- Una excepción desharía también el intento apuntado arriba. Se contesta con el mismo error (404 y el mismo texto) sin excepción:
      -- PostgREST toma el código de respuesta de aquí y guarda la transacción. La app lo recibe como error, igual que antes.
      perform set_config('response.status', '404', true);
      return 'perfil no encontrado';
    end if;
    raise exception 'perfil no encontrado' using errcode = 'P0002';
  end if;

  perform privado.turno_amigos(yo, otro);
  select * into fila from public.amistades where (de = yo and para = otro) or (de = otro and para = yo);
  if found then
    if fila.estado = 'aceptada' then return 'amigo'; end if;
    if fila.de = otro then
      if not privado.cabe_amigo(yo) or not privado.cabe_amigo(otro) then
        raise exception 'límite de amigos alcanzado' using errcode = '54000';
      end if;
      update public.amistades set estado = 'aceptada' where de = otro and para = yo;
      return 'amigo';
    end if;
    return 'enviada';
  end if;

  if (select count(*) from public.amistades where de = yo and estado = 'pendiente') >= 30 then
    raise exception 'demasiadas solicitudes pendientes' using errcode = '54000';
  end if;
  if not privado.cabe_amigo(yo) then raise exception 'límite de amigos alcanzado' using errcode = '54000'; end if;
  insert into public.amistades (de, para) values (yo, otro);
  return 'enviada';
end $$;

create or replace function public.responder_amistad(p_id uuid, p_aceptar boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare yo uuid := privado.yo();
begin
  if p_id is not null then perform privado.turno_amigos(yo, p_id); end if;
  if not exists (select 1 from public.amistades where de = p_id and para = yo and estado = 'pendiente') then
    raise exception 'solicitud no encontrada' using errcode = 'P0002';
  end if;
  if p_aceptar then
    if not privado.cabe_amigo(yo) or not privado.cabe_amigo(p_id) then
      raise exception 'límite de amigos alcanzado' using errcode = '54000';
    end if;
    update public.amistades set estado = 'aceptada' where de = p_id and para = yo;
    return 'amigo';
  end if;
  delete from public.amistades where de = p_id and para = yo;
  return 'ninguna';
end $$;

-- ---------------------------------------------------------------------------
-- Retos
-- ---------------------------------------------------------------------------
create or replace function public.crear_reto(
  p_nombre text, p_modo text, p_dias int, p_objetivo text, p_meta int, p_invitados uuid[] default '{}', p_inicio date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := privado.yo();
  nuevo uuid;
  v_inicio date := coalesce(p_inicio, current_date);
  invitado uuid;
  personas int;
  minimo int;
  nombre_limpio text := regexp_replace(btrim(coalesce(p_nombre, '')), '\s+', ' ', 'g');
  invitados uuid[] := array(select distinct x from unnest(coalesce(p_invitados, '{}')) x where x is not null and x <> privado.yo());
begin
  if char_length(nombre_limpio) not between 3 and 40 or nombre_limpio ~ '[<>[:cntrl:]]' then
    raise exception 'nombre no válido' using errcode = '22023';
  end if;
  if p_modo not in ('individual', 'grupal') or p_dias not in (7, 14, 30) or p_objetivo not in ('entrenos', 'proteina', 'records') then
    raise exception 'reto no válido' using errcode = '22023';
  end if;
  if v_inicio < current_date - 1 or v_inicio > current_date + 1 then raise exception 'fecha no válida' using errcode = '22023'; end if;
  if coalesce(array_length(invitados, 1), 0) > 10 then raise exception 'máximo 10 invitados' using errcode = '22023'; end if;
  if p_modo = 'grupal' and coalesce(array_length(invitados, 1), 0) = 0 then raise exception 'reto no válido' using errcode = '22023'; end if;

  -- Meta mínima: 2 entrenos por semana, la mitad de los días con proteína, 1 récord por semana.
  personas := case when p_modo = 'grupal' then 1 + coalesce(array_length(invitados, 1), 0) else 1 end;
  minimo := personas * case p_objetivo when 'entrenos' then ceil(p_dias * 2 / 7.0)::int when 'proteina' then ceil(p_dias / 2.0)::int else ceil(p_dias / 7.0)::int end;
  if p_meta is null or p_meta < minimo or p_meta > 1000
     or (p_modo = 'individual' and p_objetivo in ('entrenos', 'proteina') and p_meta > p_dias) then
    raise exception 'meta no válida' using errcode = '22023';
  end if;

  -- Doble pulsación o reenvío: devuelve el reto ya creado en lugar de duplicarlo (el turno hace que el segundo vea al primero).
  perform privado.turno('reto');
  select r.id into nuevo from public.retos r
    where r.creador = yo and r.nombre = nombre_limpio and r.inicio = v_inicio and r.creado > now() - interval '10 minutes'
    limit 1;
  if nuevo is not null then return nuevo; end if;

  perform privado.limitar('reto', 10, interval '1 day');
  if (select count(*) from public.retos r where r.creador = yo and r.inicio + r.dias > current_date) >= 10 then
    raise exception 'tienes demasiados retos activos' using errcode = '54000';
  end if;
  foreach invitado in array invitados loop
    if not privado.son_amigos(yo, invitado) then raise exception 'solo puedes invitar a amigos' using errcode = '42501'; end if;
  end loop;

  insert into public.retos (creador, nombre, modo, dias, objetivo, meta, inicio)
  values (yo, nombre_limpio, p_modo, p_dias, p_objetivo, p_meta, v_inicio)
  returning id into nuevo;
  insert into public.participantes_reto (reto, usuario, estado) values (nuevo, yo, 'aceptado');
  insert into public.participantes_reto (reto, usuario) select nuevo, x from unnest(invitados) x on conflict do nothing;
  return nuevo;
end $$;

create or replace function public.responder_reto(p_reto uuid, p_aceptar boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare yo uuid := privado.yo();
begin
  if not exists (select 1 from public.participantes_reto where reto = p_reto and usuario = yo and estado = 'invitado') then
    raise exception 'invitación no encontrada' using errcode = 'P0002';
  end if;
  if p_aceptar then
    if exists (select 1 from public.retos r where r.id = p_reto and r.inicio + r.dias <= current_date) then
      raise exception 'el reto ya terminó' using errcode = '22023';
    end if;
    update public.participantes_reto set estado = 'aceptado' where reto = p_reto and usuario = yo;
  else
    delete from public.participantes_reto where reto = p_reto and usuario = yo;
  end if;
  return true;
end $$;

-- Mis retos: de quien no es tu amigo solo ves el apodo si ya se unió y no es invisible. Quien sale como «Participante» lleva un
-- identificador que solo sirve dentro de ese reto y esa respuesta, nunca el suyo. Las invitaciones a retos terminados ya no se enseñan.
create or replace function public.mis_retos()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with yo as (select privado.yo() as id)
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'nombre', r.nombre, 'modo', r.modo, 'dias', r.dias, 'objetivo', r.objetivo, 'meta', r.meta,
    'inicio', r.inicio, 'creado_por_mi', r.creador = (select id from yo),
    'mi_estado', mp.estado,
    'terminado', r.inicio + r.dias <= current_date,
    'dias_restantes', greatest(0, (r.inicio + r.dias) - current_date),
    'cumplido', privado.reto_cumplido(r.id, (select id from yo)),
    'participantes', (select jsonb_agg(jsonb_build_object(
        'id', case when g.se_ve then g.usuario::text else 'participante-' || g.orden end,
        'apodo', case when g.se_ve then g.apodo else 'Participante' end,
        'yo', g.usuario = (select id from yo), 'estado', g.estado,
        'progreso', case when g.estado = 'aceptado' then privado.progreso(r.id, g.usuario) else 0 end)
        order by g.usuario = (select id from yo) desc, g.se_ve desc, case when g.se_ve then g.apodo end, g.orden)
      from (
        select x.*, row_number() over (partition by x.se_ve order by md5(r.id::text || x.usuario::text)) as orden
        from (
          select p.usuario, p.estado, pf.apodo,
            (p.usuario = (select id from yo) or privado.son_amigos((select id from yo), p.usuario)
              or (p.estado = 'aceptado' and pf.visible <> 'nadie')) as se_ve
          from public.participantes_reto p join public.perfiles pf on pf.id = p.usuario
          where p.reto = r.id and not privado.bloqueado((select id from yo), p.usuario)
        ) x
      ) g)
  ) order by (r.inicio + r.dias <= current_date), r.inicio desc), '[]'::jsonb)
  from public.retos r
  join public.participantes_reto mp on mp.reto = r.id and mp.usuario = (select id from yo)
  where r.inicio + r.dias > current_date - 60
    and (mp.estado = 'aceptado' or r.inicio + r.dias > current_date);
$$;

-- ---------------------------------------------------------------------------
-- Apodos: además de las reglas de siempre, se compara cómo se VE el apodo (letras de otros alfabetos, números y separadores)
-- ---------------------------------------------------------------------------
create or replace function privado.apodo_limpio(p text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  a text := regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g');
  visto text;
  palabra text;
begin
  if char_length(a) not between 2 and 24 or a !~ '^[[:alnum:]][[:alnum:] ._-]*$' then
    raise exception 'apodo no válido' using errcode = '22023';
  end if;
  -- Sin tildes ni variantes de ancho o estilo, en minúsculas y con las letras y números que se confunden pasados a su letra latina
  -- (la ele, la i mayúscula y el uno se ven igual: las tres cuentan como «i», también en las palabras reservadas).
  visto := lower(regexp_replace(normalize(a, NFKD), '[\u0300-\u036f]', '', 'g'));
  visto := translate(visto,
    'авсԁеһіјкӏморѕтухАВСЕНІЈКМОРЅТУХαεικνορτυχϳΑΒΕΗΙΚΜΝΟΡΤΥΧϹϲıȷłøđħŧɑƒᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜ013457ηгпғɾոսl',
    'abcdehijkimopstyxabcehijkmopstyxaeikvoptuxjabehikmnoptyxccijiodhtafabcdefghijkimnoprstuoieastnrnfrnui');
  foreach palabra in array array['forja', 'admin', 'soporte', 'oficiai', 'moderador', 'staff', 'support'] loop
    -- la palabra seguida en cualquier sitio, o deletreada con separadores («F.O.R.J.A») como palabra suelta («For Jaime» sí vale)
    if visto ~ palabra
       or visto ~ ('(^|[ ._-])' || regexp_replace(palabra, '(.)(?=.)', '\1[ ._-]*', 'g') || '($|[ ._-])') then
      raise exception 'apodo no válido' using errcode = '22023';
    end if;
  end loop;
  return a;
end $$;

-- ---------------------------------------------------------------------------
-- Registrar entrenos: de uno en uno por persona, con tope de entrenos por día y de marcas guardadas
-- ---------------------------------------------------------------------------
create or replace function public.registrar_entreno(
  p_id text, p_dia date, p_minutos int, p_series int, p_descarga boolean default false, p_marcas jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := privado.yo();
  m jsonb;
  nombre text;
  peso numeric;
  previo numeric;
  nuevos int := 0;
  guardadas int;
  fila public.actividad;
begin
  if p_id is null or char_length(p_id) not between 1 and 64 then raise exception 'id no válido' using errcode = '22023'; end if;

  perform privado.turno('entreno');
  select * into fila from public.actividad where user_id = yo and id = p_id;
  if found then
    return jsonb_build_object('ok', true, 'nuevo', false, 'records', fila.records, 'cuenta', fila.cuenta);
  end if;

  -- Solo se aceptan entrenos de los últimos 7 días y nunca futuros (+1 día por zonas horarias).
  if p_dia is null or p_dia > current_date + 1 or p_dia < current_date - 7 then
    raise exception 'fecha fuera de plazo' using errcode = '22023';
  end if;
  if p_minutos is null or p_minutos not between 0 and 600 or p_series is null or p_series not between 0 and 300 then
    raise exception 'datos de entreno no válidos' using errcode = '22023';
  end if;
  if (select count(*) from public.actividad where user_id = yo and creado > now() - interval '1 hour') >= 20 then
    raise exception 'demasiados registros, espera un poco' using errcode = '54000';
  end if;
  if (select count(*) from public.actividad where user_id = yo and dia = p_dia) >= 20 then
    raise exception 'demasiados entrenos en un mismo día' using errcode = '22023';
  end if;
  if p_marcas is null or jsonb_typeof(p_marcas) <> 'array' or jsonb_array_length(p_marcas) > 40 then
    raise exception 'marcas no válidas' using errcode = '22023';
  end if;

  -- Récords: superar tu propia marca, como mucho un 20 % de golpe (subidas mayores no puntúan).
  select count(*) into guardadas from public.marcas where user_id = yo;
  for m in select * from jsonb_array_elements(p_marcas) loop
    nombre := lower(btrim(m ->> 'e'));
    begin
      peso := (m ->> 'kg')::numeric;
    exception when others then
      continue;
    end;
    if nombre is null or char_length(nombre) not between 1 and 60 or peso is null or peso <= 0 or peso > 500 then
      continue;
    end if;
    select kg into previo from public.marcas where user_id = yo and ejercicio = nombre;
    if previo is null then
      -- 1.000 ejercicios distintos por persona: a partir de ahí no se guardan ejercicios nuevos; los que ya tenía siguen igual.
      continue when guardadas >= 1000;
      insert into public.marcas (user_id, ejercicio, kg) values (yo, nombre, peso);
      guardadas := guardadas + 1;
    elsif peso > previo then
      if not coalesce(p_descarga, false) and peso <= previo * 1.2 then
        nuevos := nuevos + 1;
      end if;
      update public.marcas set kg = peso, actualizado = now() where user_id = yo and ejercicio = nombre;
    end if;
  end loop;

  insert into public.actividad (user_id, id, dia, minutos, series, descarga, records)
  values (yo, p_id, p_dia, p_minutos, p_series, coalesce(p_descarga, false), least(nuevos, 40))
  returning * into fila;
  perform privado.congelar_objetivo(yo, p_dia);

  return jsonb_build_object('ok', true, 'nuevo', true, 'records', fila.records, 'cuenta', fila.cuenta);
end $$;

-- ---------------------------------------------------------------------------
-- Capturas de opiniones: cada persona ve y borra solo las suyas (la app las borra, con la API de Storage, antes de borrar la cuenta)
-- ---------------------------------------------------------------------------
-- La sesión de una cuenta recién borrada sigue siendo válida hasta que caduca: sin perfil ya no se admite ninguna captura.
create or replace function public.mis_adjuntos_usados()
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select case when exists (select 1 from public.perfiles p where p.id = (select auth.uid())) then
    (select count(*)::int from storage.objects o
      where o.bucket_id = 'opiniones-adjuntos' and (storage.foldername(o.name))[1] = (select auth.uid())::text)
    else 2147483647 end;
$$;

drop policy if exists "opiniones-adjuntos: ver solo mi carpeta" on storage.objects;
create policy "opiniones-adjuntos: ver solo mi carpeta" on storage.objects
  for select to authenticated
  using (bucket_id = 'opiniones-adjuntos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "opiniones-adjuntos: borrar solo mi carpeta" on storage.objects;
create policy "opiniones-adjuntos: borrar solo mi carpeta" on storage.objects
  for delete to authenticated
  using (bucket_id = 'opiniones-adjuntos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Permisos: los mismos de siempre (nada para anónimos; las funciones internas, para nadie)
-- ---------------------------------------------------------------------------
revoke all on all functions in schema privado from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['solicitar_amistad(text, uuid)', 'responder_amistad(uuid, boolean)',
    'crear_reto(text, text, int, text, int, uuid[], date)', 'responder_reto(uuid, boolean)', 'mis_retos()',
    'registrar_entreno(text, date, int, int, boolean, jsonb)', 'mis_adjuntos_usados()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

commit;
