-- ============================================================
-- 033 — anon no ejecuta funciones internas
-- ============================================================
-- El asesor de seguridad de Supabase (10-oct-2026) mostró que anon podía
-- ejecutar 19 funciones `security definer`. Cinco son públicas a propósito
-- (verify_certificate, get_guardian_request, grant_guardian_authorization,
-- fn_platform_capabilities, fn_registration_policy). Las otras catorce nacieron
-- abiertas porque nadie les quitó el EXECUTE que Postgres da a PUBLIC por
-- defecto (lección 8): trece funciones de trigger y fn_guardian_ok.
--
-- No eran explotables —una función de trigger no se puede invocar por la API—
-- pero es la misma "seguridad por accidente" que cerró la 031 para las tablas.
--
-- Un trigger NO necesita EXECUTE para dispararse: Postgres lo comprueba al
-- crear el trigger, no al ejecutarlo. Probado en transacción con rollback
-- contra producción antes de escribir esto: con el permiso quitado, una
-- persona con sesión sigue pudiendo editar su perfil (fn_guard_profile_privileges
-- + set_updated_at), el cambio de correo en auth sigue copiándose, y las cinco
-- funciones públicas responden igual a anon.

do $m$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
              and has_function_privilege('anon', p.oid, 'execute') loop
    execute format('revoke execute on function %s from public, anon', f);
  end loop;
end $m$;

-- La usan las personas con sesión (y las funciones definer por dentro); anon no.
revoke execute on function fn_guardian_ok(uuid) from public, anon;
grant  execute on function fn_guardian_ok(uuid) to authenticated;

-- Las dos únicas funciones que quedaban sin search_path fijo.
alter function fn_haversine(double precision, double precision, double precision, double precision) set search_path = public;
alter function set_updated_at() set search_path = public;

-- Comprobación: anon solo ejecuta la lista blanca.
do $mig$
declare v text;
begin
  select string_agg(p.proname, ', ' order by p.proname) into v
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
     and p.proname not in ('verify_certificate','get_guardian_request','grant_guardian_authorization',
                           'fn_platform_capabilities','fn_registration_policy');
  if v is not null then raise exception '033: anon todavía puede ejecutar: %', v; end if;
  if not has_function_privilege('authenticated', 'fn_guardian_ok(uuid)', 'execute') then
    raise exception '033: authenticated perdió fn_guardian_ok';
  end if;
  if not has_function_privilege('anon', 'verify_certificate(text)', 'execute') then
    raise exception '033: anon perdió verify_certificate';
  end if;
end $mig$;
