-- ============================================================
-- 045 — Comunidad de miembros + notificaciones en el teléfono
-- ============================================================
-- Decisiones de Jesús (29-nov-2026, ver PRD.md):
--   · La parte social (muro general, eventos, líderes) es para quien terminó
--     el curso o ya sirve; quien está cursando no la ve hasta terminar.
--   · Publica el liderazgo; los miembros comentan, reaccionan y marcan «Voy».
--   · Sin chat entre miembros (hay menores).
-- Mismo patrón que el muro (012): tablas con RLS y SIN políticas (deny-all);
-- todo entra y sale por RPCs security definer. `anon` no ejecuta nada nuevo.
--
-- Notificaciones push: cada fila nueva de `notifications` llama (pg_net,
-- asíncrono) a la función de borde `send-push`, que respeta las preferencias
-- de la persona y envía a sus teléfonos. Queda APAGADO hasta que se carguen
-- las claves (app_settings.push.enabled = true): aplicar esta migración antes
-- que el código no cambia nada de lo que ya funciona.

create extension if not exists pg_net with schema extensions;

create or replace function fn_church_tz() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select value #>> '{}' from app_settings where key = 'church_timezone'), 'America/New_York');
$$;

-- ---------- ¿quién es parte de la comunidad? ----------
-- El mismo criterio que muestra el menú «Comunidad» (fn_my_nav.can_community).
create or replace function fn_is_community_user(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_user is not null and exists (
    select 1 from profiles p where p.id = p_user and p.account_status = 'active'
      and (
        coalesce(p.active_member, false)
        or exists (select 1 from user_roles r where r.user_id = p_user and r.role in ('pastor','superadmin'))
        or exists (select 1 from ministry_leaders l where l.user_id = p_user)
        or exists (select 1 from step_speakers s where s.user_id = p_user)
        or exists (select 1 from ministry_servants v where v.user_id = p_user)
        or exists (select 1 from wall_publishers w where w.user_id = p_user)
        or exists (select 1 from ministry_assignments ma join ministries mi on mi.id = ma.ministry_id
                    where ma.user_id = p_user and ma.status in ('assigned','active')
                      and mi.status = 'active' and mi.deleted_at is null)
      ));
$$;

create or replace function fn_can_community() returns boolean
language sql stable security definer set search_path = public as $$
  select fn_is_community_user(auth.uid()) and fn_guardian_ok(auth.uid());
$$;

-- ¿Ve esta persona lo que es de un ministerio? Miembros vigentes, su director,
-- sus servidores y la administración.
create or replace function fn_is_in_ministry(p_user uuid, p_ministry uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from ministry_assignments where user_id = p_user and ministry_id = p_ministry and status in ('assigned','active'))
      or exists (select 1 from ministry_leaders where user_id = p_user and ministry_id = p_ministry)
      or exists (select 1 from ministry_servants where user_id = p_user and ministry_id = p_ministry)
      or exists (select 1 from user_roles where user_id = p_user and role in ('pastor','superadmin'));
$$;

-- ---------- menú ----------
create or replace function fn_my_nav()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_role text; v_admin boolean; v_active boolean; v_leader boolean;
  v_speaker boolean; v_assigned boolean; v_pending boolean; v_publisher boolean; v_step boolean;
begin
  if v_uid is null then
    return jsonb_build_object('role','participant','is_admin',false,'is_leader',false,
      'is_speaker',false,'is_active_member',false,'can_ministries',false,'can_wall',false,'can_community',false);
  end if;
  v_role := fn_role()::text;
  v_admin := v_role in ('pastor','superadmin');
  select coalesce(active_member,false) into v_active from profiles where id = v_uid;
  v_leader  := exists (select 1 from ministry_leaders where user_id = v_uid);
  v_speaker := exists (select 1 from step_speakers where user_id = v_uid);
  v_assigned := exists (select 1 from ministry_assignments ma
                        join ministries mi on mi.id = ma.ministry_id
                        where ma.user_id = v_uid and ma.status in ('assigned','active')
                          and mi.status = 'active' and mi.deleted_at is null);
  v_pending := exists (select 1 from member_requests where user_id = v_uid and status = 'pending');
  v_publisher := exists (select 1 from wall_publishers where user_id = v_uid);
  v_step := exists (select 1 from enrollments e
                    join course_cycles c on c.id = e.cycle_id
                    join course_sessions s on s.cycle_id = c.id and s.step_number between 1 and 4
                    where e.user_id = v_uid and c.status = 'active' and c.deleted_at is null
                      and e.status in ('registered','enrolled','in_progress','requirements_pending'));
  return jsonb_build_object(
    'role', v_role, 'is_admin', v_admin, 'is_leader', v_leader or v_admin,
    'is_speaker', v_speaker, 'is_active_member', v_active,
    'can_ministries', v_active or v_assigned or v_leader or v_admin or v_pending,
    'can_wall', v_active or v_assigned or v_leader or v_speaker or v_admin or v_publisher or v_step,
    'can_community', fn_is_community_user(v_uid)
  );
end $$;

-- ============================================================
-- EVENTOS
-- ============================================================
create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text check (description is null or char_length(description) <= 4000),
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text check (location is null or char_length(location) <= 200),
  image_path text,
  ministry_id uuid references ministries(id) on delete cascade,   -- null = de toda la iglesia
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancel_reason text,
  deleted_at timestamptz,
  constraint chk_event_fin check (ends_at is null or ends_at >= starts_at)
);
create index if not exists idx_events_upcoming on events (starts_at) where deleted_at is null;

create table if not exists event_rsvps (
  event_id uuid not null references events(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists idx_event_rsvps_user on event_rsvps (user_id);

alter table events enable row level security;
alter table event_rsvps enable row level security;
revoke all on events, event_rsvps from anon, authenticated;

create or replace function fn_can_view_event(p_ministry uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select fn_can_community()
     and (p_ministry is null or fn_is_in_ministry(auth.uid(), p_ministry));
$$;

create or replace function fn_can_manage_event(p_ministry uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and fn_is_active_account() and (
    fn_is_admin()
    or (p_ministry is not null and fn_is_ministry_leader_of(p_ministry))
  );
$$;

-- Personas que reciben el aviso de un evento (sin la que lo crea).
create or replace function fn_event_audience(p_ministry uuid, p_except uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id from profiles p
   where p.id is distinct from p_except
     and p.account_status = 'active'
     and fn_is_community_user(p.id)
     and (p_ministry is null or fn_is_in_ministry(p.id, p_ministry));
$$;

create or replace function fn_event_json(e events, p_detail boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
    'location', e.location, 'image_path', e.image_path, 'ministry_id', e.ministry_id,
    'ministry_name', (select name from ministries where id = e.ministry_id),
    'cancelled', e.cancelled_at is not null, 'cancel_reason', e.cancel_reason,
    'going_count', (select count(*)::int from event_rsvps r where r.event_id = e.id),
    'i_am_going', exists (select 1 from event_rsvps r where r.event_id = e.id and r.user_id = auth.uid()),
    'can_manage', fn_can_manage_event(e.ministry_id)
  ) || case when p_detail then jsonb_build_object(
    'description', e.description,
    'created_by_name', (select first_name || ' ' || last_name from profiles where id = e.created_by),
    'attendees', case when fn_can_manage_event(e.ministry_id) then coalesce((
        select jsonb_agg(jsonb_build_object('name', pr.first_name || ' ' || pr.last_name, 'photo', pr.photo_url)
                         order by pr.first_name, pr.last_name)
          from event_rsvps r join profiles pr on pr.id = r.user_id where r.event_id = e.id), '[]'::jsonb)
      else null end
  ) else '{}'::jsonb end;
$$;

-- Próximos (por defecto) o pasados. Un evento sigue en «próximos» hasta que termina
-- (o 3 horas después de empezar si no tiene hora de fin).
create or replace function list_events(p_past boolean default false, p_limit int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not fn_can_community() then raise exception 'La comunidad se abre al terminar el curso.'; end if;
  return coalesce((
    select jsonb_agg(fn_event_json(e, false) order by
                     case when p_past then null else e.starts_at end asc,
                     case when p_past then e.starts_at end desc)
      from (select * from events e
             where e.deleted_at is null
               and fn_can_view_event(e.ministry_id)
               and (case when p_past then coalesce(e.ends_at, e.starts_at + interval '3 hours') < now()
                         else coalesce(e.ends_at, e.starts_at + interval '3 hours') >= now() end)
             order by case when p_past then null else e.starts_at end asc,
                      case when p_past then e.starts_at end desc
             limit greatest(1, least(coalesce(p_limit, 30), 100))) e
  ), '[]'::jsonb);
end $$;

create or replace function get_event(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v events%rowtype;
begin
  select * into v from events where id = p_id and deleted_at is null;
  if not found or not fn_can_view_event(v.ministry_id) then raise exception 'Este evento no existe o no es para ti.'; end if;
  return fn_event_json(v, true);
end $$;

-- Dónde puede crear eventos quien llama (para el formulario).
create or replace function get_my_event_scopes()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'general', fn_is_admin() and fn_is_active_account(),
    'ministries', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name) order by m.name)
        from ministries m
       where m.status = 'active' and m.deleted_at is null and fn_can_manage_event(m.id)), '[]'::jsonb)
  );
$$;

create or replace function save_event(
  p_id uuid, p_title text, p_description text, p_starts_at timestamptz, p_ends_at timestamptz,
  p_location text, p_ministry uuid, p_image_path text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_old events%rowtype;
  v_id uuid;
  v_user uuid;
  v_when text;
begin
  if auth.uid() is null then raise exception 'Sesion no valida.'; end if;
  if p_title is null or char_length(btrim(p_title)) < 3 then raise exception 'Ponle un nombre al evento (3 letras o mas).'; end if;
  if p_starts_at is null then raise exception 'Elige la fecha y la hora del evento.'; end if;
  if p_ends_at is not null and p_ends_at < p_starts_at then raise exception 'El evento no puede terminar antes de empezar.'; end if;
  if p_image_path is not null and p_image_path !~ ('^' || auth.uid()::text || '/eventos/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$') then
    raise exception 'La foto no es valida. Vuelve a subirla.';
  end if;

  if p_id is null then
    if not fn_can_manage_event(p_ministry) then raise exception 'No puedes crear eventos aqui.'; end if;
    if p_starts_at < now() - interval '1 hour' then raise exception 'La fecha del evento ya paso.'; end if;
    insert into events (title, description, starts_at, ends_at, location, image_path, ministry_id, created_by)
    values (btrim(p_title), nullif(btrim(p_description), ''), p_starts_at, p_ends_at,
            nullif(btrim(p_location), ''), p_image_path, p_ministry, auth.uid())
    returning id into v_id;
    v_when := to_char(p_starts_at at time zone fn_church_tz(), 'DD/MM HH12:MI AM');
    for v_user in select * from fn_event_audience(p_ministry, auth.uid()) loop
      perform fn_notify_user(v_user, 'event', 'Nuevo evento: ' || btrim(p_title),
                             v_when || coalesce(' · ' || nullif(btrim(p_location), ''), ''), '/eventos/' || v_id);
    end loop;
    return v_id;
  end if;

  select * into v_old from events where id = p_id and deleted_at is null;
  if not found then raise exception 'El evento ya no existe.'; end if;
  if not fn_can_manage_event(v_old.ministry_id) then raise exception 'No puedes editar este evento.'; end if;
  if p_ministry is distinct from v_old.ministry_id then raise exception 'No se puede cambiar para quien es un evento ya creado.'; end if;
  if v_old.cancelled_at is not null then raise exception 'El evento esta cancelado.'; end if;
  update events set title = btrim(p_title), description = nullif(btrim(p_description), ''),
                    starts_at = p_starts_at, ends_at = p_ends_at, location = nullif(btrim(p_location), ''),
                    image_path = p_image_path, updated_at = now()
   where id = p_id;
  -- Si cambió cuándo o dónde, se avisa a quienes van.
  if p_starts_at is distinct from v_old.starts_at or nullif(btrim(p_location), '') is distinct from v_old.location then
    v_when := to_char(p_starts_at at time zone fn_church_tz(), 'DD/MM HH12:MI AM');
    for v_user in select user_id from event_rsvps where event_id = p_id and user_id <> auth.uid() loop
      perform fn_notify_user(v_user, 'event_update', 'Cambio en ' || btrim(p_title),
                             'Ahora: ' || v_when || coalesce(' · ' || nullif(btrim(p_location), ''), ''), '/eventos/' || p_id);
    end loop;
  end if;
  return p_id;
end $$;

create or replace function cancel_event(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v events%rowtype; v_user uuid;
begin
  select * into v from events where id = p_id and deleted_at is null;
  if not found then raise exception 'El evento ya no existe.'; end if;
  if not fn_can_manage_event(v.ministry_id) then raise exception 'No puedes cancelar este evento.'; end if;
  if v.cancelled_at is not null then return; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then raise exception 'Escribe el motivo de la cancelacion.'; end if;
  update events set cancelled_at = now(), cancel_reason = btrim(p_reason), updated_at = now() where id = p_id;
  perform fn_audit('cancel_event', 'events', p_id, btrim(p_reason), jsonb_build_object('title', v.title));
  for v_user in select user_id from event_rsvps where event_id = p_id and user_id <> auth.uid() loop
    perform fn_notify_user(v_user, 'event_cancel', 'Cancelado: ' || v.title, btrim(p_reason), '/eventos/' || p_id);
  end loop;
end $$;

create or replace function rsvp_event(p_id uuid, p_going boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v events%rowtype;
begin
  select * into v from events where id = p_id and deleted_at is null;
  if not found or not fn_can_view_event(v.ministry_id) then raise exception 'Este evento no existe o no es para ti.'; end if;
  if p_going then
    if v.cancelled_at is not null then raise exception 'Este evento se cancelo.'; end if;
    if coalesce(v.ends_at, v.starts_at + interval '3 hours') < now() then raise exception 'Este evento ya paso.'; end if;
    insert into event_rsvps (event_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  else
    delete from event_rsvps where event_id = p_id and user_id = auth.uid();
  end if;
  return jsonb_build_object(
    'going_count', (select count(*)::int from event_rsvps where event_id = p_id),
    'i_am_going', exists (select 1 from event_rsvps where event_id = p_id and user_id = auth.uid()));
end $$;

-- ============================================================
-- LÍDERES: solo nombre, foto, rol y ministerio (nunca contacto privado)
-- ============================================================
create or replace function list_leaders()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not fn_can_community() then raise exception 'La comunidad se abre al terminar el curso.'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.user_id, 'name', x.name, 'photo', x.photo,
                                        'roles', x.roles, 'orden', x.orden) order by x.orden, x.name)
    from (
      select r.user_id, pr.first_name || ' ' || pr.last_name as name, pr.photo_url as photo,
             jsonb_agg(jsonb_build_object('label', r.label, 'ministry_id', r.ministry_id) order by r.orden, r.label) as roles,
             min(r.orden) as orden
      from (
        select ur.user_id, case ur.role when 'pastor' then 'Pastor' else 'Equipo pastoral' end as label,
               null::uuid as ministry_id, case ur.role when 'pastor' then 1 else 2 end as orden
          from user_roles ur where ur.role in ('pastor','superadmin')
        union all
        select ml.user_id, 'Director de ' || m.name, m.id, 3
          from ministry_leaders ml join ministries m on m.id = ml.ministry_id
         where m.status = 'active' and m.deleted_at is null
        union all
        select ss.user_id, 'Orador del Paso ' || ss.step_number, null, 4 from step_speakers ss
        union all
        select ms.user_id, coalesce(nullif(btrim(ms.title), ''), 'Servidor') || ' · ' || m.name, m.id, 5
          from ministry_servants ms join ministries m on m.id = ms.ministry_id
         where ms.show_in_profile and m.status = 'active' and m.deleted_at is null
      ) r
      join profiles pr on pr.id = r.user_id and pr.account_status = 'active'
      group by r.user_id, pr.first_name, pr.last_name, pr.photo_url
    ) x
  ), '[]'::jsonb);
end $$;

-- ============================================================
-- FOTOS (muro y eventos) — bucket privado «comunidad»
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comunidad', 'comunidad', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

alter table posts add column if not exists images jsonb not null default '[]'::jsonb;
alter table posts drop constraint if exists chk_post_images;
alter table posts add constraint chk_post_images check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 4);

-- ¿Puede quien llama ver este archivo? Solo si es la foto de una publicación o un
-- evento que esa persona puede ver (o si lo subió ella misma).
create or replace function fn_can_read_community_object(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    split_part(p_name, '/', 1) = auth.uid()::text
    or exists (select 1 from posts p where p.deleted_at is null
                and p.images @> jsonb_build_array(jsonb_build_object('path', p_name))
                and fn_can_view_wall(p.wall, p.ministry_id, p.step_number))
    or exists (select 1 from events e where e.deleted_at is null and e.image_path = p_name
                and fn_can_view_event(e.ministry_id))
  );
$$;

create or replace function fn_can_upload_community_object(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and fn_is_active_account()
     and split_part(p_name, '/', 1) = auth.uid()::text
     and (
       (split_part(p_name, '/', 2) = 'muro' and (
          fn_can_post_wall('general', null, null)
          or exists (select 1 from ministry_leaders where user_id = auth.uid())
          or exists (select 1 from step_speakers where user_id = auth.uid())
          or exists (select 1 from ministry_servants where user_id = auth.uid() and can_post_wall)))
       or (split_part(p_name, '/', 2) = 'eventos' and (fn_is_admin() or exists (select 1 from ministry_leaders where user_id = auth.uid())))
     );
$$;

drop policy if exists comunidad_leer on storage.objects;
create policy comunidad_leer on storage.objects for select to authenticated
  using (bucket_id = 'comunidad' and public.fn_can_read_community_object(name));
drop policy if exists comunidad_subir on storage.objects;
create policy comunidad_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'comunidad' and public.fn_can_upload_community_object(name));
drop policy if exists comunidad_borrar on storage.objects;
create policy comunidad_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'comunidad' and split_part(name, '/', 1) = auth.uid()::text);

-- create_post con fotos (firma nueva; la vieja de 4 argumentos se elimina para
-- que PostgREST no tenga dos candidatas).
drop function if exists create_post(wall_kind, uuid, integer, text);
create or replace function create_post(p_wall wall_kind, p_ministry uuid, p_step integer, p_content text,
                                       p_images jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_img jsonb := coalesce(p_images, '[]'::jsonb);
  v_item jsonb;
  v_text text := coalesce(btrim(p_content), '');
begin
  if auth.uid() is null then raise exception 'Sesion no valida.'; end if;
  if jsonb_typeof(v_img) <> 'array' or jsonb_array_length(v_img) > 4 then raise exception 'Puedes subir hasta 4 fotos.'; end if;
  for v_item in select * from jsonb_array_elements(v_img) loop
    if coalesce(v_item->>'path', '') !~ ('^' || auth.uid()::text || '/muro/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$') then
      raise exception 'Una de las fotos no es valida. Vuelve a subirla.';
    end if;
  end loop;
  if char_length(v_text) < 1 and jsonb_array_length(v_img) = 0 then
    raise exception 'Escribe algo o agrega una foto antes de publicar.';
  end if;
  if char_length(v_text) > 5000 then
    raise exception 'La publicacion es demasiado larga (maximo 5000 caracteres).';
  end if;
  if not fn_can_post_wall(p_wall, p_ministry, p_step) then
    raise exception 'No tienes permiso para publicar en este muro.';
  end if;
  if p_wall = 'ministry' and not exists (
    select 1 from ministries where id = p_ministry and status = 'active' and deleted_at is null
  ) then
    raise exception 'El ministerio no esta activo.';
  end if;
  -- posts.content exige texto: una publicación solo de fotos guarda un espacio fino (U+2009),
  -- que btrim() no quita, y get_wall_posts lo devuelve vacío.
  insert into posts (wall, ministry_id, step_number, author_id, content, images)
  values (p_wall,
          case when p_wall = 'ministry' then p_ministry else null end,
          case when p_wall = 'step' then p_step else null end,
          auth.uid(), case when v_text = '' then chr(8201) else v_text end,
          (select coalesce(jsonb_agg(jsonb_build_object('path', e->>'path', 'alt', left(coalesce(e->>'alt', ''), 200))), '[]'::jsonb)
             from jsonb_array_elements(v_img) e))
  returning id into v_id;
  return v_id;
end $$;

create or replace function get_wall_posts(p_wall wall_kind, p_ministry uuid default null, p_step integer default null,
  p_before timestamptz default null, p_before_id uuid default null, p_limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if not fn_can_view_wall(p_wall, p_ministry, p_step) then
    raise exception 'No tienes acceso a este muro.';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id desc) from (
      select p.id, btrim(p.content, ' ' || chr(8201)) as content, p.created_at, p.images,
             pr.first_name || ' ' || pr.last_name as author_name,
             pr.photo_url as author_photo,
             (p.author_id = v_uid) as is_mine,
             (select coalesce(jsonb_object_agg(r.reaction, r.n), '{}'::jsonb)
                from (select reaction, count(*)::int as n from post_reactions where post_id = p.id group by reaction) r
             ) as reactions,
             (select reaction::text from post_reactions where post_id = p.id and user_id = v_uid) as my_reaction,
             (select count(*)::int from post_comments c where c.post_id = p.id and c.deleted_at is null) as comment_count,
             (p.author_id = v_uid or fn_is_wall_mod(p.wall, p.ministry_id, p.step_number)) as can_delete
      from posts p
      join profiles pr on pr.id = p.author_id
      where p.wall = p_wall
        and p.ministry_id is not distinct from p_ministry
        and p.step_number is not distinct from p_step
        and p.deleted_at is null
        and (p_before is null
             or (p.created_at, p.id) < (p_before, coalesce(p_before_id, '00000000-0000-0000-0000-000000000000'::uuid)))
      order by p.created_at desc, p.id desc
      limit greatest(1, least(coalesce(p_limit, 20), 50))
    ) t
  ), '[]'::jsonb);
end $$;

-- Lo último del muro general para Inicio (sin comentarios ni reacciones).
create or replace function get_latest_general_posts(p_limit int default 2)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not fn_can_view_wall('general', null, null) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (
      select p.id, left(btrim(p.content, ' ' || chr(8201)), 280) as content, p.created_at,
             jsonb_array_length(p.images) as image_count,
             pr.first_name || ' ' || pr.last_name as author_name, pr.photo_url as author_photo
        from posts p join profiles pr on pr.id = p.author_id
       where p.wall = 'general' and p.deleted_at is null
       order by p.created_at desc limit greatest(1, least(coalesce(p_limit, 2), 10))
    ) t), '[]'::jsonb);
end $$;

-- Aviso de publicación nueva: en el general, a la comunidad; en un ministerio, a su gente.
create or replace function fn_trg_notify_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_autor text; v_link text; v_txt text;
begin
  if new.wall = 'step' then return new; end if;
  select first_name into v_autor from profiles where id = new.author_id;
  v_txt := nullif(btrim(new.content, ' ' || chr(8201)), '');
  v_txt := coalesce(left(v_txt, 140), case when jsonb_array_length(new.images) > 0 then 'Compartió fotos.' else '' end);
  if new.wall = 'general' then
    v_link := '/muro';
    for v_user in select * from fn_event_audience(null, new.author_id) loop
      perform fn_notify_user(v_user, 'post', coalesce(v_autor, 'La iglesia') || ' publicó en el muro', v_txt, v_link);
    end loop;
  else
    v_link := '/muro?w=' || 'm:' || new.ministry_id;
    for v_user in select * from fn_event_audience(new.ministry_id, new.author_id) loop
      perform fn_notify_user(v_user, 'post', coalesce(v_autor, 'Tu ministerio') || ' publicó en tu ministerio', v_txt, v_link);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists t_notify_post on posts;
create trigger t_notify_post after insert on posts for each row execute function fn_trg_notify_post();

-- ============================================================
-- NOTIFICACIONES EN EL TELÉFONO (Web Push)
-- ============================================================
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  fail_count int not null default 0
);
create index if not exists idx_push_subs_user on push_subscriptions (user_id);

-- Categorías que la persona silenció en el teléfono (la campana de la app sigue igual).
create table if not exists notification_prefs (
  user_id uuid primary key references profiles(id) on delete cascade,
  muted text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table notifications add column if not exists pushed_at timestamptz;

alter table push_subscriptions enable row level security;
alter table notification_prefs enable row level security;
revoke all on push_subscriptions, notification_prefs from anon, authenticated;

insert into app_settings (key, value, description)
values ('push', '{"enabled": false, "public_key": null}'::jsonb,
        'Notificaciones en el teléfono. enabled=true solo cuando la función send-push y sus claves están cargadas.')
on conflict (key) do nothing;

create or replace function get_push_config()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'enabled', coalesce((select (value->>'enabled')::boolean from app_settings where key = 'push'), false),
    'public_key', (select value->>'public_key' from app_settings where key = 'push'));
$$;

create or replace function save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sesion no valida.'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'Suscripcion no valida.';
  end if;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, fail_count = 0;
end $$;

create or replace function remove_push_subscription(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

create or replace function get_my_notification_prefs()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'muted', coalesce((select to_jsonb(muted) from notification_prefs where user_id = auth.uid()), '[]'::jsonb),
    'devices', (select count(*)::int from push_subscriptions where user_id = auth.uid()));
$$;

create or replace function set_notification_prefs(p_muted text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sesion no valida.'; end if;
  if exists (select 1 from unnest(coalesce(p_muted, '{}')) m
              where m not in ('curso','mensajes','avisos','comunidad','eventos','ministerios')) then
    raise exception 'Categoria no valida.';
  end if;
  insert into notification_prefs (user_id, muted, updated_at)
  values (auth.uid(), coalesce(p_muted, '{}'), now())
  on conflict (user_id) do update set muted = excluded.muted, updated_at = now();
end $$;

-- Cada notificación nueva dispara el envío al teléfono (asíncrono: si falla,
-- la notificación igual queda guardada y se ve en la app).
create or replace function fn_trg_push_notification() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_cfg jsonb;
  v_secret text;
begin
  select value into v_cfg from app_settings where key = 'push';
  if coalesce((v_cfg->>'enabled')::boolean, false) is not true then return new; end if;
  if not exists (select 1 from push_subscriptions where user_id = new.user_id) then return new; end if;
  begin
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1;
    if v_secret is null then return new; end if;
    perform net.http_post(
      url := 'https://xqwirfdsvlyaviiuiely.supabase.co/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
      body := jsonb_build_object('notification_id', new.id),
      timeout_milliseconds := 5000);
  exception when others then
    null;  -- nunca romper la acción que generó el aviso
  end;
  return new;
end $$;
drop trigger if exists t_push_notification on notifications;
create trigger t_push_notification after insert on notifications for each row execute function fn_trg_push_notification();

-- Configuración de envío para la función de borde (solo service_role).
-- Las claves viven en el Vault de Supabase, nunca en el repo ni en archivos:
--   push_hook_secret   lo que la base manda en Authorization al llamar a send-push
--   vapid_private_key  la clave privada VAPID (la pública va en app_settings.push)
create or replace function fn_push_server_config()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'hook', (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1),
    'private_key', (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_private_key' limit 1),
    'public_key', (select value->>'public_key' from app_settings where key = 'push'),
    'subject', 'mailto:proximopaso01@gmail.com');
$$;
revoke all on function fn_push_server_config() from public, anon, authenticated;
grant execute on function fn_push_server_config() to service_role;

-- ---------- permisos: nada para anon; lo justo para authenticated ----------
do $$
declare f text;
begin
  foreach f in array array[
    'fn_church_tz()', 'fn_is_community_user(uuid)', 'fn_can_community()', 'fn_is_in_ministry(uuid, uuid)',
    'fn_can_view_event(uuid)', 'fn_can_manage_event(uuid)', 'fn_event_audience(uuid, uuid)',
    'fn_event_json(events, boolean)', 'list_events(boolean, integer)', 'get_event(uuid)',
    'get_my_event_scopes()', 'save_event(uuid, text, text, timestamptz, timestamptz, text, uuid, text)',
    'cancel_event(uuid, text)', 'rsvp_event(uuid, boolean)', 'list_leaders()',
    'fn_can_read_community_object(text)', 'fn_can_upload_community_object(text)',
    'create_post(wall_kind, uuid, integer, text, jsonb)', 'get_wall_posts(wall_kind, uuid, integer, timestamptz, uuid, integer)',
    'get_latest_general_posts(integer)', 'fn_trg_notify_post()', 'get_push_config()',
    'save_push_subscription(text, text, text, text)', 'remove_push_subscription(text)',
    'get_my_notification_prefs()', 'set_notification_prefs(text[])', 'fn_trg_push_notification()', 'fn_my_nav()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
  end loop;
  foreach f in array array[
    'fn_can_community()', 'list_events(boolean, integer)', 'get_event(uuid)', 'get_my_event_scopes()',
    'save_event(uuid, text, text, timestamptz, timestamptz, text, uuid, text)', 'cancel_event(uuid, text)',
    'rsvp_event(uuid, boolean)', 'list_leaders()', 'create_post(wall_kind, uuid, integer, text, jsonb)',
    'get_wall_posts(wall_kind, uuid, integer, timestamptz, uuid, integer)', 'get_latest_general_posts(integer)',
    'get_push_config()', 'save_push_subscription(text, text, text, text)', 'remove_push_subscription(text)',
    'get_my_notification_prefs()', 'set_notification_prefs(text[])', 'fn_my_nav()',
    -- las políticas de Storage las evalúan con el rol de quien llama
    'fn_can_read_community_object(text)', 'fn_can_upload_community_object(text)'
  ] loop
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
