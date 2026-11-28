-- 042 — Tanda C de la auditoría del 27-nov-2026: las cuatro decisiones de Jesús.
--
--  1. Quien se retira NO vuelve solo al mismo ciclo: lo decide quien administra
--     el curso, que puede reactivar la inscripción (reactivate_enrollment).
--  2. Pasar a alguien al ciclo siguiente lo decide quien administra, desde su
--     consola (move_enrollment). Conserva el test, el Dream Team y, si se pide,
--     los pasos ya hechos.
--  3. El servidor de un paso puede corregir la asistencia a mano en las clases
--     de su paso (manual_attendance, remove_attendance, get_session_roster).
--  4. Un Servidor (rol coordinator) ve solo a las personas de sus ciclos, ya no
--     todos los perfiles de la iglesia.
--
-- Los cambios sobre funciones existentes van sobre la definición VIVA, anclados
-- en el texto exacto y con `raise exception` si el ancla no aparece (lección 10).

-- ---------------------------------------------------------------------------
-- 3. Quién puede corregir la asistencia a mano de una clase
-- ---------------------------------------------------------------------------
create or replace function public.fn_can_fix_attendance(p_session uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    (select fn_is_coordinator_of(cs.cycle_id) from course_sessions cs where cs.id = p_session), false)
    or fn_servant_runs_session(p_session, 'can_show_qr')
    or fn_servant_runs_step(p_session, 'can_approve_attendance');
$$;

create or replace function public.manual_attendance(p_session uuid, p_user uuid, p_reason text, p_method attendance_method default 'manual_admin'::attendance_method)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; e record;
begin
  select * into s from course_sessions where id = p_session;
  if s is null then raise exception 'sesión no encontrada'; end if;
  if not fn_can_fix_attendance(p_session) then raise exception 'no autorizado'; end if;
  -- Igual que al aprobar solicitudes: nadie se marca a sí mismo, salvo el
  -- Servidor del ciclo, que responde por la clase.
  if p_user = auth.uid() and not fn_is_coordinator_of(s.cycle_id) then
    raise exception 'No puedes registrar tu propia asistencia. Pídeselo a otro servidor o a quien administra el curso.';
  end if;
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'el motivo es obligatorio (mínimo 5 caracteres)'; end if;
  select * into e from enrollments where user_id = p_user and cycle_id = s.cycle_id and status not in ('withdrawn','cancelled');
  if e is null then raise exception 'la persona no está inscrita en este ciclo'; end if;
  insert into attendance_records (session_id, user_id, enrollment_id, method, result, recorded_by, manual_reason)
  values (p_session, p_user, e.id, coalesce(p_method, 'manual_admin'), 'valid', auth.uid(), trim(p_reason))
  on conflict (session_id, user_id) do nothing;
  perform fn_audit('manual_attendance', 'attendance_records', p_session, p_reason, jsonb_build_object('user_id', p_user, 'method', p_method));
  perform fn_refresh_enrollment(e.id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.remove_attendance(p_session uuid, p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare s record; eid uuid;
begin
  select * into s from course_sessions where id = p_session;
  if s is null or not fn_can_fix_attendance(p_session) then raise exception 'no autorizado'; end if;
  if p_user = auth.uid() and not fn_is_coordinator_of(s.cycle_id) then
    raise exception 'No puedes corregir tu propia asistencia. Pídeselo a otro servidor o a quien administra el curso.';
  end if;
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'el motivo es obligatorio'; end if;
  select enrollment_id into eid from attendance_records where session_id = p_session and user_id = p_user;
  delete from attendance_records where session_id = p_session and user_id = p_user;
  perform fn_audit('remove_attendance', 'attendance_records', p_session, p_reason, jsonb_build_object('user_id', p_user));
  if eid is not null then perform fn_refresh_enrollment(eid); end if;
end $$;

-- El servidor de paso no ve las inscripciones del ciclo (RLS), así que la lista
-- de la clase le llega por aquí: solo nombres, sin correo ni teléfono.
create or replace function public.get_session_roster(p_session uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_cycle uuid;
begin
  if not fn_can_fix_attendance(p_session) then raise exception 'no autorizado'; end if;
  select cycle_id into v_cycle from course_sessions where id = p_session;
  return jsonb_build_object(
    'records', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ar.id, 'user_id', ar.user_id, 'method', ar.method, 'result', ar.result,
        'distance_meters', ar.distance_meters, 'accuracy_meters', ar.accuracy_meters,
        'recorded_at', ar.recorded_at, 'manual_reason', ar.manual_reason,
        'profiles', jsonb_build_object('first_name', p.first_name, 'last_name', p.last_name))
        order by ar.recorded_at)
      from attendance_records ar join profiles p on p.id = ar.user_id
      where ar.session_id = p_session), '[]'::jsonb),
    'enrolled', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', e.user_id, 'status', e.status,
        'profiles', jsonb_build_object('first_name', p.first_name, 'last_name', p.last_name))
        order by p.first_name, p.last_name)
      from enrollments e join profiles p on p.id = e.user_id
      where e.cycle_id = v_cycle and e.status not in ('withdrawn','cancelled')), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------------
-- 4. Un Servidor ve solo a la gente de sus ciclos
-- ---------------------------------------------------------------------------
create or replace function public.fn_coordinator_can_see_profile(p_profile uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
      select 1 from cycle_coordinators me
        join enrollments e on e.cycle_id = me.cycle_id
       where me.user_id = auth.uid() and e.user_id = p_profile)
    or exists (
      select 1 from cycle_coordinators me
        join cycle_coordinators otro on otro.cycle_id = me.cycle_id
       where me.user_id = auth.uid() and otro.user_id = p_profile);
$$;

drop policy if exists p_profiles_self_sel on profiles;
create policy p_profiles_self_sel on profiles for select
  using (id = auth.uid() or fn_is_admin() or fn_coordinator_can_see_profile(id));

-- get_progress dejaba a cualquier Servidor ver el avance de cualquier persona;
-- ya lo cubre fn_is_coordinator_of(e.cycle_id), que mira el ciclo.
do $mig$
declare def text;
  ancla text := 'e.user_id <> auth.uid() and not fn_is_staff() and not fn_is_coordinator_of(e.cycle_id)';
  nuevo text := 'e.user_id <> auth.uid() and not fn_is_admin() and not fn_is_coordinator_of(e.cycle_id)';
begin
  def := pg_get_functiondef('public.get_progress(uuid)'::regprocedure);
  if position(nuevo in def) = 0 then
    if position(ancla in def) = 0 then raise exception '042: no encontré el permiso de get_progress'; end if;
    execute replace(def, ancla, nuevo);
  end if;
end $mig$;

-- ---------------------------------------------------------------------------
-- 1. Quien se retiró no vuelve solo al mismo ciclo: se le dice a quién pedirlo
-- ---------------------------------------------------------------------------
do $mig$
declare def text;
  ancla text := '  if exists (select 1 from enrollments where user_id=auth.uid() and cycle_id=p_cycle) then';
  nuevo text := '  if exists (select 1 from enrollments where user_id=auth.uid() and cycle_id=p_cycle and status in (''withdrawn'',''cancelled'')) then
    raise exception ''Te retiraste de este ciclo. Para volver a él, habla con quien administra el curso: puede reactivar tu inscripción.''; end if;
' || ancla;
begin
  def := pg_get_functiondef('public.enroll_in_cycle(uuid)'::regprocedure);
  if position('Te retiraste de este ciclo' in def) = 0 then
    if position(ancla in def) = 0 then raise exception '042: no encontré el control de inscripción doble en enroll_in_cycle'; end if;
    execute replace(def, ancla, nuevo);
  end if;
end $mig$;

create or replace function public.reactivate_enrollment(p_enrollment uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare e record; otra text;
begin
  if not fn_is_admin() then raise exception 'Solo quien administra el curso puede reactivar una inscripción.'; end if;
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'El motivo es obligatorio (mínimo 5 caracteres).'; end if;
  select * into e from enrollments where id = p_enrollment;
  if e is null then raise exception 'Inscripción no encontrada.'; end if;
  if e.status not in ('withdrawn','cancelled') then raise exception 'Esta inscripción ya está activa.'; end if;
  if not exists (select 1 from course_cycles where id = e.cycle_id and deleted_at is null
                   and status in ('draft','registration_open','active')) then
    raise exception 'Ese ciclo ya terminó. Para que siga el curso, usa «Pasar a otro ciclo».';
  end if;
  select cc.name into otra from enrollments x join course_cycles cc on cc.id = x.cycle_id
   where x.user_id = e.user_id and x.id <> e.id and x.status not in ('withdrawn','cancelled','completed','certified') limit 1;
  if otra is not null then
    raise exception 'Esta persona ya está inscrita en «%». Para devolverla aquí, usa «Pasar a otro ciclo» desde esa inscripción.', otra;
  end if;
  update enrollments set status = 'enrolled' where id = p_enrollment;
  perform fn_refresh_enrollment(p_enrollment);
  perform fn_audit('reactivate_enrollment', 'enrollments', p_enrollment, trim(p_reason), null);
  perform fn_notify_user(e.user_id, 'enrollment', 'Volviste al curso',
    'Quien administra el curso reactivó tu inscripción. Mira tus próximas clases.', '/inicio');
end $$;

-- ---------------------------------------------------------------------------
-- 2. Pasar a alguien a otro ciclo (normalmente el siguiente)
-- ---------------------------------------------------------------------------
create or replace function public.move_enrollment(p_enrollment uuid, p_target_cycle uuid, p_reason text, p_keep_steps boolean default true)
returns uuid language plpgsql security definer set search_path = public as $$
declare e record; t record; origen text; nid uuid; ya record; s record; ns uuid; copiados int := 0;
begin
  if not fn_is_admin() then raise exception 'Solo quien administra el curso puede pasar a alguien de ciclo.'; end if;
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'El motivo es obligatorio (mínimo 5 caracteres).'; end if;
  select * into e from enrollments where id = p_enrollment;
  if e is null then raise exception 'Inscripción no encontrada.'; end if;
  if e.status in ('completed','certified') then raise exception 'Esta persona ya terminó el curso en ese ciclo.'; end if;
  if e.cycle_id = p_target_cycle then raise exception 'Elige un ciclo distinto al actual.'; end if;
  select * into t from course_cycles where id = p_target_cycle and deleted_at is null;
  if t is null or t.status not in ('draft','registration_open','active') then
    raise exception 'Ese ciclo no está disponible (tiene que estar en preparación, con inscripciones abiertas o en curso).';
  end if;
  select name into origen from course_cycles where id = e.cycle_id;

  select * into ya from enrollments where user_id = e.user_id and cycle_id = p_target_cycle;
  if ya.id is not null and ya.status not in ('withdrawn','cancelled') then
    raise exception 'Esta persona ya está inscrita en «%».', t.name;
  end if;

  update enrollments set status = 'withdrawn' where id = p_enrollment and status not in ('withdrawn','cancelled');
  if ya.id is not null then
    update enrollments set status = 'enrolled' where id = ya.id;
    nid := ya.id;
  else
    insert into enrollments (user_id, cycle_id, status) values (e.user_id, p_target_cycle, 'enrolled') returning id into nid;
  end if;

  -- El test y el Dream Team son de la persona, no del ciclo: se llevan.
  update assessment_attempts a set enrollment_id = nid
   where a.enrollment_id = p_enrollment and a.completed_at is not null
     and not exists (select 1 from assessment_attempts b
                      where b.enrollment_id = nid and b.assessment_id = a.assessment_id and b.user_id = a.user_id);
  update dream_team_forms set enrollment_id = nid
   where enrollment_id = p_enrollment and completed_at is not null
     and not exists (select 1 from dream_team_forms where enrollment_id = nid);

  -- Los pasos ya hechos se copian a la clase del mismo paso del ciclo nuevo,
  -- marcados como traídos de otro ciclo (quedan en el historial).
  if p_keep_steps then
    for s in
      select cs.step_number from attendance_records ar join course_sessions cs on cs.id = ar.session_id
       where ar.user_id = e.user_id and cs.cycle_id = e.cycle_id and ar.result = 'valid'
         and not cs.is_certification and cs.step_number between 1 and 4
    loop
      select id into ns from course_sessions
       where cycle_id = p_target_cycle and step_number = s.step_number and not is_certification
         and status <> 'cancelled' limit 1;
      if ns is not null then
        insert into attendance_records (session_id, user_id, enrollment_id, method, result, recorded_by, manual_reason)
        values (ns, e.user_id, nid, 'imported', 'valid', auth.uid(), 'Paso hecho en el ciclo «' || coalesce(origen, '') || '»')
        on conflict (session_id, user_id) do nothing;
        copiados := copiados + 1;
      end if;
    end loop;
  end if;

  perform fn_refresh_enrollment(nid);
  perform fn_audit('move_enrollment', 'enrollments', nid, trim(p_reason),
    jsonb_build_object('from_enrollment', p_enrollment, 'from_cycle', e.cycle_id, 'to_cycle', p_target_cycle,
                       'keep_steps', p_keep_steps, 'steps_copied', copiados));
  perform fn_notify_guardian(e.user_id, 'enrollment', 'Cambio de ciclo',
    'Pasó del ciclo "' || coalesce(origen, '') || '" al ciclo "' || coalesce(t.name, '') || '" del curso Próximo Paso.');
  return nid;
end $$;

-- Permisos: solo usuarios con sesión (033 dejó a anon sin funciones).
revoke execute on function public.fn_can_fix_attendance(uuid) from public, anon;
revoke execute on function public.get_session_roster(uuid) from public, anon;
revoke execute on function public.fn_coordinator_can_see_profile(uuid) from public, anon;
revoke execute on function public.reactivate_enrollment(uuid, text) from public, anon;
revoke execute on function public.move_enrollment(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.fn_can_fix_attendance(uuid) to authenticated;
grant execute on function public.get_session_roster(uuid) to authenticated;
grant execute on function public.fn_coordinator_can_see_profile(uuid) to authenticated;
grant execute on function public.reactivate_enrollment(uuid, text) to authenticated;
grant execute on function public.move_enrollment(uuid, uuid, text, boolean) to authenticated;
