-- 043 — Decisión de Jesús (28-nov-2026): los administradores deciden quién
-- vuelve al curso. Quien se retiró de un ciclo ya no se inscribe solo en NINGÚN
-- ciclo: un administrador lo reactiva o lo pasa de ciclo desde su ficha
-- (reactivate_enrollment / move_enrollment, migración 042).
--
-- De paso se cumple la regla de siempre ("una inscripción activa a la vez"),
-- que enroll_in_cycle no comprobaba. Ambas comprobaciones van justo antes del
-- control de cupo, sobre la definición viva y con ancla (lección 10).
-- enroll_by_attendance_token llama a enroll_in_cycle, así que hereda la regla.
do $mig$
declare def text;
  ancla text := '  if c.capacity is not null then';
  nuevo text := '  if exists (select 1 from enrollments where user_id=auth.uid() and status in (''registered'',''enrolled'',''in_progress'',''requirements_pending'')) then
    raise exception ''Ya estás inscrito en otro ciclo. Si necesitas cambiarte, habla con quien administra el curso.''; end if;
  if exists (select 1 from enrollments where user_id=auth.uid() and status = ''withdrawn'') then
    raise exception ''Te retiraste del curso. Para volver, escríbele a quien administra el curso: ellos te inscriben.''; end if;
' || ancla;
begin
  def := pg_get_functiondef('public.enroll_in_cycle(uuid)'::regprocedure);
  if position('Te retiraste del curso. Para volver' in def) = 0 then
    if position(ancla in def) = 0 then raise exception '043: no encontré el control de cupo en enroll_in_cycle'; end if;
    execute replace(def, ancla, nuevo);
  end if;
end $mig$;
