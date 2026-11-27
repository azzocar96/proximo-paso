-- ============================================================
-- 038 — El lugar de las clases es un ajuste; inscribirse desde el QR
-- ============================================================
-- 1) Para crear un ciclo había que escribir latitud y longitud a mano. Ahora el
--    lugar de las clases vive en app_settings.class_location y los ciclos nuevos
--    lo toman de ahí (se cambia en Configuración, con "usar mi ubicación actual").
--    Se crea con el salón que la iglesia ya venía usando.
-- 2) Quien llega nuevo a una clase por el QR (escanea → crea su cuenta → vuelve
--    al QR) aún no está inscrito, y la app solo le decía "no estás inscrito".
--    enroll_by_attendance_token lo inscribe al ciclo de ESE código. No cambia
--    ninguna regla: por dentro llama a enroll_in_cycle, con todas sus
--    comprobaciones (plazo, inscripción tardía, cupo, permiso del representante).

insert into app_settings (key, value, description)
values ('class_location',
        jsonb_build_object(
          'name', 'Salón Australia · Summit',
          'address', coalesce((select value #>> '{}' from app_settings where key = 'church_address'), ''),
          'latitude', 28.5550609, 'longitude', -81.3371297, 'radius_m', 150),
        'Dónde son las clases: los ciclos nuevos toman de aquí el lugar y la ubicación')
on conflict (key) do nothing;

create or replace function public.enroll_by_attendance_token(p_token text)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_cycle uuid;
begin
  if auth.uid() is null then raise exception 'inicia sesión'; end if;
  select s.cycle_id into v_cycle
    from attendance_tokens t join course_sessions s on s.id = t.session_id
   where t.token = p_token and not t.revoked and t.expires_at > now();
  if v_cycle is null then
    raise exception 'Ese código ya venció. Escanea el que está en la pantalla del salón ahora.' using errcode = 'P0001';
  end if;
  return enroll_in_cycle(v_cycle);
end $function$;

revoke execute on function public.enroll_by_attendance_token(text) from public, anon;
grant  execute on function public.enroll_by_attendance_token(text) to authenticated;

do $mig$
declare v text;
begin
  if not exists (select 1 from app_settings where key = 'class_location' and (value ->> 'latitude') is not null) then
    raise exception '038: falta class_location';
  end if;
  select string_agg(p.proname, ', ' order by p.proname) into v from pg_proc p
   where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
     and p.proname not in ('verify_certificate','get_guardian_request','grant_guardian_authorization',
                           'fn_platform_capabilities','fn_registration_policy');
  if v is not null then raise exception '038: anon ejecuta de más: %', v; end if;
end $mig$;
