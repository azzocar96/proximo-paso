-- 044 — Al marcar el Paso 4, la base fallaba al crear el certificado.
--
-- fn_refresh_enrollment arma el estado del certificado con un CASE, y un CASE
-- de dos textos vale `text`, no `certificate_status`: el insert reventaba con
-- "column status is of type certificate_status but expression is of type text".
-- Como register_attendance llama a esta función, la persona que escaneaba el
-- Paso 4 recibía un error y NO quedaba ni su asistencia ni su certificado.
-- Lo encontró la simulación completa del 28-nov-2026 (venía desde la 002:
-- nunca se había llegado al Paso 4 en producción).
do $mig$
declare
  def text := pg_get_functiondef('fn_refresh_enrollment(uuid)'::regprocedure);
  viejo text := 'case when auto_ok then ''pending_approval'' else ''eligible'' end,';
  nuevo text := '(case when auto_ok then ''pending_approval'' else ''eligible'' end)::certificate_status,';
begin
  if position(nuevo in def) > 0 then return; end if;   -- ya aplicada
  if position(viejo in def) = 0 then
    raise exception '044: no encontré el CASE del estado del certificado en fn_refresh_enrollment';
  end if;
  execute replace(def, viejo, nuevo);
end $mig$;
