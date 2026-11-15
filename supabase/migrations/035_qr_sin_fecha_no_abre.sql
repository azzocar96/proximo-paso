-- ============================================================
-- 035 — Con qr_solo_el_dia encendido, una clase SIN fecha no abre QR
-- ============================================================
-- La 030 hizo que el QR solo se abra el día de la clase (regla de negocio, NO
-- cambia). Pero la condición era
--   `s.session_date is not null and s.session_date <> hoy`
-- y una sesión sin fecha se la saltaba: su QR se podía abrir cualquier día,
-- que es justo lo que la regla quería evitar (asistencias de clases que no
-- han pasado). Ahora, si el ajuste está encendido:
--   - sin fecha           → no abre, y dice que primero hay que ponerle fecha;
--   - fecha distinta a hoy → no abre (mensaje de siempre).
-- Con qr_solo_el_dia apagado, todo sigue como antes (sin fecha incluida).
--
-- Escrita sobre la definición VIVA de producción leída el 15-nov-2026
-- (lección 10). Solo cambia ese bloque. CREATE OR REPLACE conserva permisos.

create or replace function public.open_attendance(p_session uuid, p_ttl_minutes integer default null::integer)
 returns table(token text, expires_at timestamp with time zone)
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare s record; ttl int; tok text; exp timestamptz; v_solo_el_dia boolean; v_hoy date;
begin
  select cs.*, cc.id as cid into s from course_sessions cs join course_cycles cc on cc.id=cs.cycle_id where cs.id=p_session;
  if s is null then raise exception 'sesión no encontrada'; end if;
  -- NUEVO (019): además del coordinador, el servidor del curso asignado a ese paso.
  if not (fn_is_coordinator_of(s.cid) or fn_servant_runs_session(p_session, 'can_show_qr')) then
    raise exception 'No estás autorizado para abrir la asistencia de esta clase.';
  end if;
  v_solo_el_dia := coalesce((select (value #>> '{}')::boolean from app_settings where key = 'qr_solo_el_dia'), true);
  v_hoy := (now() at time zone coalesce((select value #>> '{}' from app_settings where key = 'church_timezone'), 'America/New_York'))::date;
  if v_solo_el_dia and s.session_date is null then
    raise exception 'Esta clase todavía no tiene fecha. Ponle fecha en el ciclo (Admin → Ciclos) y el QR se podrá abrir ese mismo día.' using errcode = 'P0001';
  end if;
  if v_solo_el_dia and s.session_date <> v_hoy then
    raise exception 'Esta clase es el %. El QR solo se abre ese mismo día, para que nadie quede con una asistencia de una clase que no ha pasado. Si necesitas probar, pide a la administración que apague "qr_solo_el_dia" en Configuración.', to_char(s.session_date, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  ttl := coalesce(p_ttl_minutes, (select (value #>> '{}')::int from app_settings where key='default_token_ttl_min'), 30);
  update attendance_tokens set revoked=true where session_id=p_session and revoked=false;
  tok := encode(gen_random_bytes(32),'hex');
  exp := now() + make_interval(mins => ttl);
  insert into attendance_tokens (session_id, token, expires_at, created_by) values (p_session, tok, exp, auth.uid());
  update course_sessions set qr_active=true, status='open',
    attendance_open_at = coalesce(attendance_open_at, now()),
    attendance_close_at = greatest(coalesce(attendance_close_at, exp), exp)
  where id=p_session;
  perform fn_audit('open_attendance','course_sessions',p_session,null,jsonb_build_object('ttl_min',ttl));
  return query select tok, exp;
end $function$;

do $mig$
begin
  if has_function_privilege('anon', 'public.open_attendance(uuid, integer)', 'execute') then
    raise exception '035: anon puede ejecutar open_attendance';
  end if;
  if not has_function_privilege('authenticated', 'public.open_attendance(uuid, integer)', 'execute') then
    raise exception '035: authenticated perdió open_attendance';
  end if;
end $mig$;
