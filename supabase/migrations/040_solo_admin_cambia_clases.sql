-- 040 — Solo quien administra cambia la fecha, la hora o el lugar de una clase.
-- Antes la regla dejaba a cualquier Servidor del ciclo editar la fila completa
-- de una clase: podía moverla de día sin motivo y sin que quedara registrado.
-- Abrir y cerrar el QR, y reprogramar, NO dependen de esta regla: son funciones
-- con permisos propios (open_attendance, close_attendance,
-- cancel_and_reschedule_session).
drop policy if exists p_sess_upd on course_sessions;
create policy p_sess_upd on course_sessions for update
  using (fn_is_admin()) with check (fn_is_admin());
