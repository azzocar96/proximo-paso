-- ============================================================
-- 037 — "Hoy" de la iglesia en toda la base, y nunca quedarse sin administrador
-- ============================================================
-- 1) Quedaban cuatro funciones con `current_date` (fecha en UTC: desde las
--    7 PM de Orlando ya es "mañana"):
--      · handle_new_user        → la edad al registrarse (un menor podía pasar
--                                 por adulto unas horas antes de cumplir 18);
--      · get_week_birthdays     → cumpleaños de la semana;
--      · get_servant_sessions   → clases que ve el servidor;
--      · fn_refresh_enrollment  → fecha del certificado cuando el ciclo no trae.
--    Ahora todas usan fn_church_today(): la fecha en app_settings.church_timezone.
--    (enroll_in_cycle y open_attendance ya lo hacían desde la 034 y la 030.)
-- 2) set_user_role dejaba quitarle el rol al último administrador o pastor: un
--    clic equivocado y nadie podía volver a administrar la app. Ahora se niega.
--
-- Los parches de (1) se anclan en el texto VIVO de cada función y fallan si el
-- ancla no está (lección 10). CREATE OR REPLACE conserva dueño y permisos.

create or replace function public.fn_church_today()
 returns date
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select (now() at time zone coalesce(
    (select value #>> '{}' from app_settings where key = 'church_timezone'), 'America/New_York'))::date;
$function$;
revoke execute on function public.fn_church_today() from public, anon;
grant  execute on function public.fn_church_today() to authenticated;

do $p$
declare f regprocedure; def text;
begin
  foreach f in array array[
    'public.handle_new_user()'::regprocedure,
    'public.get_week_birthdays()'::regprocedure,
    'public.get_servant_sessions()'::regprocedure,
    'public.fn_refresh_enrollment(uuid)'::regprocedure
  ] loop
    def := pg_get_functiondef(f);
    if position('current_date' in def) > 0 then
      execute replace(def, 'current_date', 'fn_church_today()');
    elsif position('fn_church_today()' in def) = 0 then
      raise exception '037: % no usa current_date ni fn_church_today()', f;
    end if;
  end loop;
end $p$;

create or replace function public.set_user_role(p_user uuid, p_role app_role)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if fn_role() not in ('superadmin','pastor') then
    raise exception 'solo el administrador o el pastor pueden asignar roles';
  end if;
  if p_role = 'admin' then
    raise exception 'el rol "admin" quedó reemplazado por Director de Ministerio: asígnalo desde Ministerios, no desde aquí';
  end if;
  -- 037: no se le quita el nivel más alto a la última persona que lo tiene.
  if p_role not in ('superadmin','pastor')
     and exists (select 1 from user_roles where user_id = p_user and role in ('superadmin','pastor'))
     and not exists (select 1 from user_roles where user_id <> p_user and role in ('superadmin','pastor')) then
    raise exception 'Es la única persona con rol de administrador o pastor. Dale ese rol a alguien más antes de cambiárselo.' using errcode = 'P0001';
  end if;
  delete from user_roles where user_id=p_user and role <> 'participant';
  if p_role <> 'participant' then
    insert into user_roles (user_id, role, assigned_by) values (p_user, p_role, auth.uid())
    on conflict (user_id, role) do nothing;
  end if;
  perform fn_audit('set_role','user_roles',p_user,null,jsonb_build_object('role',p_role));
end $function$;

do $mig$
declare v text;
begin
  select string_agg(p.proname, ', ') into v from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
     and pg_get_functiondef(p.oid) ~* '\mcurrent_date\M';
  if v is not null then raise exception '037: todavía usan current_date: %', v; end if;
  if has_function_privilege('anon', 'public.fn_church_today()', 'execute') then
    raise exception '037: anon puede ejecutar fn_church_today';
  end if;
  select string_agg(p.proname, ', ' order by p.proname) into v from pg_proc p
   where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
     and p.proname not in ('verify_certificate','get_guardian_request','grant_guardian_authorization',
                           'fn_platform_capabilities','fn_registration_policy');
  if v is not null then raise exception '037: anon ejecuta de más: %', v; end if;
end $mig$;
