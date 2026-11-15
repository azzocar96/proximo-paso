-- ============================================================
-- 034 — La inscripción tardía cuenta el día en la zona de la iglesia
-- ============================================================
-- enroll_in_cycle bloquea a quien quiere entrar a un ciclo que ya empezó
-- (regla de negocio de la 025, NO cambia). Comparaba `session_date < current_date`,
-- y current_date es la fecha en UTC: desde las 7 PM de Orlando en invierno
-- (8 PM en verano) la base ya está "en el día siguiente". Resultado: el sábado
-- por la noche, víspera del Paso 1, alguien que se inscribía de buena fe podía
-- recibir "este ciclo ya empezó" un día antes de tiempo.
--
-- Ahora "hoy" es la fecha local de app_settings.church_timezone (por defecto
-- America/New_York), igual que ya hace open_attendance desde la 030.
--
-- Escrita sobre la definición VIVA de producción leída el 15-nov-2026 (no sobre
-- la copia del repo: lección 10). Lo único que cambia es esa comparación.
-- CREATE OR REPLACE conserva dueño y permisos (EXECUTE solo authenticated).

create or replace function public.enroll_in_cycle(p_cycle uuid)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare c record; n int; eid uuid; v_hoy date;
begin
  if auth.uid() is null then raise exception 'inicia sesión'; end if;
  if not fn_guardian_ok() then raise exception 'Tu cuenta está esperando la autorización de tu representante. En cuanto la dé, podrás inscribirte.' using errcode = 'P0001'; end if;
  select * into c from course_cycles where id=p_cycle and deleted_at is null;
  if c is null then raise exception 'ciclo no encontrado'; end if;
  if c.status <> 'registration_open' then raise exception 'las inscripciones de este ciclo no están abiertas'; end if;
  if c.registration_start is not null and now() < c.registration_start then raise exception 'las inscripciones aún no abren'; end if;
  if c.registration_end is not null and now() > c.registration_end then raise exception 'las inscripciones ya cerraron'; end if;
  -- 034: el día de HOY en la iglesia, no en UTC.
  v_hoy := (now() at time zone coalesce((select value #>> '{}' from app_settings where key = 'church_timezone'), 'America/New_York'))::date;
  if exists (select 1 from course_sessions s where s.cycle_id = p_cycle and s.status <> 'cancelled' and s.session_date is not null and s.session_date < v_hoy) then raise exception 'Este ciclo ya empezó y las clases se dan en orden, así que no podemos sumarte a mitad de camino. Tu cuenta queda lista: te avisamos en cuanto abra el próximo ciclo.'; end if;
  if exists (select 1 from enrollments where user_id=auth.uid() and cycle_id=p_cycle) then
    raise exception 'ya estás inscrito en este ciclo'; end if;
  if c.capacity is not null then
    select count(*) into n from enrollments where cycle_id=p_cycle and status not in ('withdrawn','cancelled');
    if n >= c.capacity then raise exception 'el ciclo alcanzó su capacidad máxima'; end if;
  end if;
  insert into enrollments (user_id, cycle_id, status) values (auth.uid(), p_cycle, 'enrolled') returning id into eid;
  perform fn_notify_guardian(auth.uid(), 'enrollment', 'Se inscribió al curso', 'Acaba de inscribirse al ciclo "' || coalesce(c.name,'') || '" del curso Próximo Paso. Las clases son presenciales en la iglesia.');
  return eid;
end $function$;

-- Comprobación: la función ya no usa current_date y sigue cerrada para anon.
do $mig$
begin
  if pg_get_functiondef('public.enroll_in_cycle(uuid)'::regprocedure) ilike '%current_date%' then
    raise exception '034: enroll_in_cycle todavía usa current_date';
  end if;
  if has_function_privilege('anon', 'public.enroll_in_cycle(uuid)', 'execute') then
    raise exception '034: anon puede ejecutar enroll_in_cycle';
  end if;
  if not has_function_privilege('authenticated', 'public.enroll_in_cycle(uuid)', 'execute') then
    raise exception '034: authenticated perdió enroll_in_cycle';
  end if;
end $mig$;
