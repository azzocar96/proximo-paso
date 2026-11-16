-- ============================================================
-- RESETEO TOTAL — dejar la app en cero antes de mudarla a su dominio
-- ============================================================
-- Decidido por Jesús Azócar el 16-nov-2026 ("todo, desde cero"). ES IRREVERSIBLE.
--
-- BORRA
--   · Todas las cuentas, salvo las de `_conservar` (ver abajo): las de prueba
--     (@prueba.local, @demo.local), las 12 de líderes con clave temporal que
--     nunca se usaron y las de participantes.
--   · Todos los ciclos y sus sesiones, inscripciones, asistencias y códigos QR.
--   · Certificados, intentos y resultados del test, formularios Dream Team.
--   · Cargos (directores, servidores, oradores), asignaciones y solicitudes.
--   · Muro, mensajes, notificaciones, bandeja de avisos, autorizaciones de
--     representantes, anuncios, contactos y la auditoría anterior.
--   · Los ministerios de demostración ("(DEMO)" y "PRUEBA …").
--
-- CONSERVA
--   · app_settings (nombre, marca, pasos, zona horaria, privacidad, ajustes).
--   · Los ministerios reales, el test y sus preguntas, las preguntas Dream Team.
--   · Las cuentas de `_conservar`, con su rol, sin inscripciones ni historial.
--
-- QUIÉN SE CONSERVA: por defecto, quien ya tiene un rol de equipo (servidor,
-- pastor o administrador) en una cuenta propia: sin clave temporal y sin correo
-- de alias. Para conservar a alguien más, añade su id a `_conservar` donde se
-- indica (ids, no correos: este repositorio es público).
--
-- ENSAYO: cambia el `commit;` del final por `rollback;` y lee la tabla.
-- No toca Storage (las fotos de perfil huérfanas se borran desde el panel).

begin;
set local statement_timeout = '60s';

create temp table _conservar on commit drop as
  select p.id from profiles p
   where not p.must_change_password
     and p.email not like '%+%' and p.email not like '%.local'
     and exists (select 1 from user_roles r where r.user_id = p.id
                  and r.role in ('coordinator', 'pastor', 'superadmin'));
-- Para conservar más cuentas:
-- insert into _conservar values ('<uuid>'), ('<uuid>');

do $chk$
declare n int;
begin
  select count(*) into n from _conservar;
  raise notice 'Cuentas que se conservan: %', n;
  if n > 5 then raise exception 'Se iban a conservar % cuentas: revisa antes de seguir.', n; end if;
end $chk$;

-- 1) Lo que cuelga de ciclos y personas.
delete from attendance_records;
delete from attendance_tokens;
delete from certificates;
delete from assessment_answers;
delete from assessment_results;
delete from assessment_attempts;
delete from dream_team_answers;
delete from dream_team_forms;
delete from enrollments;
delete from cycle_coordinators;
delete from course_sessions;
delete from course_cycles;

-- 2) Comunicación.
delete from notifications;
delete from notification_outbox;
delete from guardian_authorizations;
delete from messages;
delete from conversations;
delete from post_reactions;
delete from post_comments;
delete from posts;
delete from wall_publishers;
delete from announcements;
delete from contact_requests;

-- 3) Ministerios: cargos y solicitudes fuera; los de demostración, también.
delete from member_requests;
delete from ministry_assignments;
delete from ministry_servant_steps;
delete from ministry_servants;
delete from ministry_leaders;
delete from step_speakers;
delete from ministries where name ilike '%(DEMO)%' or name ilike 'PRUEBA%';

-- 4) Referencias sin cascada hacia cuentas que se van.
delete from audit_logs;
update app_settings set updated_by = null where updated_by is not null and updated_by not in (select id from _conservar);
update assessments  set created_by = null where created_by is not null and created_by not in (select id from _conservar);
update user_roles   set assigned_by = null where assigned_by is not null and assigned_by not in (select id from _conservar);
select set_config('app.pwd_changed', 'on', true);  -- deja pasar el guardián de privilegios del perfil
update profiles set active_member_reviewed_by = null, active_member_approved_by = null, guardian_authorized_by = null
 where coalesce(active_member_reviewed_by, active_member_approved_by, guardian_authorized_by) is not null;

-- 5) Las cuentas. profiles, user_roles y lo demás caen por CASCADE.
delete from auth.users where id not in (select id from _conservar);

insert into audit_logs (actor_id, action, entity, entity_id, reason, details)
values (null, 'reset_total', 'app', null,
        'Reseteo total antes de la mudanza a dominio propio, decidido por Jesús Azócar (16-nov-2026)',
        jsonb_build_object('via', 'mantenimiento', 'cuentas_conservadas', (select count(*) from _conservar)));

select (select count(*) from auth.users)        as usuarios,
       (select count(*) from profiles)          as perfiles,
       (select string_agg(distinct role::text, ',') from user_roles) as roles_que_quedan,
       (select count(*) from course_cycles)     as ciclos,
       (select count(*) from enrollments)       as inscripciones,
       (select count(*) from attendance_records) as asistencias,
       (select count(*) from certificates)      as certificados,
       (select count(*) from notifications)     as notificaciones,
       (select count(*) from ministries)        as ministerios,
       (select count(*) from app_settings)      as ajustes,
       (select count(*) from assessment_questions) as preguntas_test,
       (select count(*) from audit_logs)        as auditoria;

commit;
