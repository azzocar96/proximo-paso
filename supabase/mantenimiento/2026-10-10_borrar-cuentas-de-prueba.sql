-- ============================================================
-- Borrar las cuentas de prueba y de demostración (una sola vez)
-- ============================================================
-- Autorizado por Jesús el 10-oct-2026. ES IRREVERSIBLE.
-- Borra: las 9 cuentas @prueba.local, las 8 @demo.local, todo lo que cuelga de
-- ellas (inscripciones, asistencias, certificados, mensajes, avisos, cargos) y
-- el ministerio "PRUEBA · Ministerio demo". No toca a ninguna persona real.
--
-- Comprobado antes (solo lectura): ninguna fila de una persona real apunta a
-- estas cuentas, salvo 3 filas de auditoría y 1 token de QR ya revocado, que
-- se conservan sin el autor (el correo queda anotado en `details`).
--
-- ⚠️ La corrida de ensayo con ROLLBACK no llegó a ejecutarse desde el agente.
-- Para ensayar: cambia el `commit;` del final por `rollback;` y mira la tabla.
-- Esperado: usuarios 15 · locales 0 · perfiles 15 · inscripciones 0 · ministerio_demo 0.

begin;

create temp table _borrar on commit drop as
  select id, email from auth.users
   where email like '%@prueba.local' or email like '%@demo.local';

do $chk$
declare n int;
begin
  select count(*) into n from _borrar;
  if n <> 17 then raise exception 'Se esperaban 17 cuentas y hay %: revisa antes de seguir.', n; end if;
end $chk$;

update audit_logs a
   set details = coalesce(a.details, '{}'::jsonb) || jsonb_build_object('actor_borrado', b.email),
       actor_id = null
  from _borrar b where a.actor_id = b.id;

update attendance_tokens set created_by = null where created_by in (select id from _borrar);
delete from notification_outbox where subject_user_id in (select id from _borrar);
delete from ministries where name = 'PRUEBA · Ministerio demo';
delete from auth.users where id in (select id from _borrar);

select (select count(*) from auth.users)                                   as usuarios,
       (select count(*) from auth.users where email like '%.local')        as locales,
       (select count(*) from profiles)                                     as perfiles,
       (select count(*) from enrollments)                                  as inscripciones,
       (select count(*) from ministries where name ilike 'PRUEBA%')        as ministerio_demo;

commit;
