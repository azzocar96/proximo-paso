-- ============================================================
-- 036 — Un certificado sin aprobar no es "válido"; correo de contacto correcto;
--       la dirección del sitio pasa a ser un ajuste (mudanza a dominio propio)
-- ============================================================
-- 1) verify_certificate decía `valid = status not in ('revoked')`: un
--    certificado todavía en revisión (eligible / pending_approval) se
--    verificaba en público como "Certificado válido". Ahora solo es válido si
--    la iglesia ya lo emitió; uno en revisión responde found=false (todavía no
--    existe para el público) y uno revocado, valid=false.
-- 2) El correo de contacto del curso es proximopaso01@gmail.com. Seguía el
--    antiguo en app_settings.church_contact, en la política de privacidad y
--    escrito a mano dentro de fn_notify_guardian.
-- 3) fn_issue_guardian_link y grant_guardian_authorization ya leen
--    app_settings.site_url, pero la clave nunca existió y caían a la dirección
--    de Netlify. Se crea con la dirección actual: el día de la mudanza basta
--    con cambiar este ajuste (y NEXT_PUBLIC_SITE_URL en Netlify).

create or replace function public.verify_certificate(p_code text)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  -- En revisión (eligible / pending_approval) todavía no existe para el público.
  select case when c.id is null or c.status in ('eligible','pending_approval') then jsonb_build_object('found',false)
    else jsonb_build_object('found',true,'name',c.full_name,'course',c.course_name,
      'date',c.completion_date,
      'valid', c.status in ('issued','physical_pending','ready_for_pickup','delivered'))
  end
  from (select 1) x left join certificates c on c.verify_code = p_code;
$function$;

-- Correo de contacto: ajustes.
update app_settings
   set value = jsonb_set(value, '{email}', '"proximopaso01@gmail.com"')
 where key = 'church_contact' and value ->> 'email' = 'proximopasogm@gmail.com';
update app_settings
   set value = replace(value::text, 'proximopasogm@gmail.com', 'proximopaso01@gmail.com')::jsonb
 where key = 'privacy_policy' and value::text like '%proximopasogm@gmail.com%';

-- Correo de contacto: dentro de fn_notify_guardian (parche anclado en el texto
-- vivo, con error si el ancla no está: lección 10).
do $p$
declare def text;
begin
  def := pg_get_functiondef('public.fn_notify_guardian(uuid,text,text,text)'::regprocedure);
  if position('proximopasogm@gmail.com' in def) > 0 then
    execute replace(def, 'proximopasogm@gmail.com', 'proximopaso01@gmail.com');
  elsif position('proximopaso01@gmail.com' in def) = 0 then
    raise exception '036: fn_notify_guardian no contiene el correo esperado';
  end if;
end $p$;

-- Dirección del sitio como ajuste (no pública: solo la leen funciones definer).
insert into app_settings (key, value)
values ('site_url', '"https://proximo-paso.netlify.app"'::jsonb)
on conflict (key) do nothing;

do $mig$
begin
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
              and pg_get_functiondef(p.oid) like '%proximopasogm@gmail.com%') then
    raise exception '036: todavía hay una función con el correo antiguo';
  end if;
  if exists (select 1 from app_settings where value::text like '%proximopasogm@gmail.com%') then
    raise exception '036: todavía hay un ajuste con el correo antiguo';
  end if;
  if not has_function_privilege('anon', 'public.verify_certificate(text)', 'execute') then
    raise exception '036: anon perdió verify_certificate';
  end if;
  if has_function_privilege('anon', 'public.fn_notify_guardian(uuid,text,text,text)', 'execute') then
    raise exception '036: anon puede ejecutar fn_notify_guardian';
  end if;
end $mig$;
