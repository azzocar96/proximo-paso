-- Prueba 05 — Comunidad y notificaciones (migración 045). Se corre en una
-- transacción que termina en ROLLBACK: no deja nada en la base.
-- Usa las cuentas que haya: un administrador, un miembro activo y otra cuenta
-- que se vuelve «participante» solo dentro de la prueba.
begin;
do $$
declare
  v_admin uuid; v_miembro uuid; v_part uuid; v_min uuid; v_min2 uuid;
  v_ev uuid; v_ev_min uuid; v_post uuid; r jsonb; n int; ok boolean;
  procedure_as text;
begin
  select ur.user_id into v_admin from user_roles ur join profiles p on p.id = ur.user_id
   where ur.role = 'superadmin' and p.account_status = 'active' limit 1;
  select p.id into v_miembro from profiles p where p.active_member and p.account_status = 'active'
     and not exists (select 1 from user_roles r where r.user_id = p.id and r.role in ('pastor','superadmin'))
   order by p.created_at limit 1;
  select p.id into v_part from profiles p where p.account_status = 'active' and p.id not in (v_admin, v_miembro)
     and not exists (select 1 from user_roles r where r.user_id = p.id and r.role in ('pastor','superadmin'))
   order by p.created_at desc limit 1;
  select id into v_min from ministries where status = 'active' and deleted_at is null order by name limit 1;
  select id into v_min2 from ministries where status = 'active' and deleted_at is null and id <> v_min order by name limit 1;
  if v_admin is null or v_miembro is null or v_part is null or v_min2 is null then
    raise exception 'Faltan cuentas o ministerios para la prueba';
  end if;
  -- Fixtures (se deshacen con el ROLLBACK)
  -- La marca de miembro activo solo la cambia un administrador (trigger t_profiles_guard):
  -- la prueba se hace pasar por uno para preparar al participante.
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  update profiles set active_member = false where id = v_part;
  if (select active_member from profiles where id = v_part) then raise exception '0: no se pudo preparar al participante'; end if;
  delete from ministry_assignments where user_id in (v_part, v_miembro);
  delete from ministry_leaders where user_id in (v_part, v_miembro);
  delete from ministry_servants where user_id in (v_part, v_miembro);
  delete from step_speakers where user_id in (v_part, v_miembro);
  delete from wall_publishers where user_id in (v_part, v_miembro);
  insert into ministry_assignments (user_id, ministry_id, status) values (v_miembro, v_min, 'active');
  update app_settings set value = '{"enabled": false, "public_key": null}' where key = 'push';

  -- 1. Admin crea un evento general y otro de un ministerio ajeno al miembro
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_ev := save_event(null, 'Cena de prueba', 'Descripción', now() + interval '3 days', null, 'Salón', null, null);
  v_ev_min := save_event(null, 'Ensayo de prueba', null, now() + interval '4 days', null, null, v_min2, null);
  r := get_my_event_scopes();
  if (r->>'general')::boolean is not true then raise exception '1: el admin debe poder crear eventos generales'; end if;
  execute 'reset role';
  select count(*) into n from notifications where kind = 'event' and link = '/eventos/' || v_ev and user_id = v_miembro;
  if n <> 1 then raise exception '1: el miembro debió recibir 1 aviso del evento general (recibió %)', n; end if;
  select count(*) into n from notifications where kind = 'event' and link = '/eventos/' || v_ev and user_id = v_part;
  if n <> 0 then raise exception '1: quien cursa no recibe avisos de la comunidad'; end if;
  select count(*) into n from notifications where link = '/eventos/' || v_ev_min and user_id = v_miembro;
  if n <> 0 then raise exception '1: el evento de otro ministerio no le llega al miembro'; end if;

  -- 2. El miembro ve el general, no el de otro ministerio; marca «Voy»
  perform set_config('request.jwt.claims', json_build_object('sub', v_miembro, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := list_events(false, 30);
  if not exists (select 1 from jsonb_array_elements(r) e where e->>'id' = v_ev::text) then raise exception '2: el miembro no ve el evento general'; end if;
  if exists (select 1 from jsonb_array_elements(r) e where e->>'id' = v_ev_min::text) then raise exception '2: el miembro ve un evento de otro ministerio'; end if;
  r := rsvp_event(v_ev, true);
  if (r->>'going_count')::int <> 1 or (r->>'i_am_going')::boolean is not true then raise exception '2: el «Voy» no quedó'; end if;
  r := get_event(v_ev);
  if r->'attendees' <> 'null'::jsonb then raise exception '2: el miembro no debe ver la lista de asistentes'; end if;
  ok := false; begin perform save_event(null, 'Intento', null, now() + interval '2 days', null, null, null, null); exception when others then ok := true; end;
  if not ok then raise exception '2: un miembro sin cargo no puede crear eventos'; end if;
  r := list_leaders();
  if jsonb_typeof(r) <> 'array' then raise exception '2: list_leaders no devolvió una lista'; end if;
  if r::text ~* '(phone|email|contact|birth)' then raise exception '2: list_leaders expone datos de contacto'; end if;
  r := fn_my_nav();
  if (r->>'can_community')::boolean is not true then raise exception '2: el miembro debe ver Comunidad'; end if;
  execute 'reset role';

  -- 3. Quien cursa no ve nada de la comunidad
  perform set_config('request.jwt.claims', json_build_object('sub', v_part, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := fn_my_nav();
  if (r->>'can_community')::boolean is not false then raise exception '3: quien cursa no debe ver Comunidad'; end if;
  ok := false; begin perform list_events(false, 30); exception when others then ok := true; end;
  if not ok then raise exception '3: quien cursa no debe listar eventos'; end if;
  ok := false; begin perform get_event(v_ev); exception when others then ok := true; end;
  if not ok then raise exception '3: quien cursa no debe abrir un evento'; end if;
  ok := false; begin perform list_leaders(); exception when others then ok := true; end;
  if not ok then raise exception '3: quien cursa no debe ver líderes'; end if;
  -- Notificaciones en el teléfono: cualquiera con sesión guarda su suscripción y sus preferencias
  perform save_push_subscription('https://push.example.com/abc', 'p256', 'auth', 'prueba');
  perform set_notification_prefs(array['comunidad']);
  r := get_my_notification_prefs();
  if (r->>'devices')::int <> 1 or r->'muted' <> '["comunidad"]'::jsonb then raise exception '3: preferencias o suscripción no quedaron'; end if;
  ok := false; begin perform set_notification_prefs(array['inventada']); exception when others then ok := true; end;
  if not ok then raise exception '3: categoría inventada aceptada'; end if;
  execute 'reset role';

  -- 4. Admin: ve asistentes, cancela con motivo y avisa a quien iba
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := get_event(v_ev);
  if jsonb_array_length(r->'attendees') <> 1 then raise exception '4: el admin debe ver 1 asistente'; end if;
  ok := false; begin perform cancel_event(v_ev, ''); exception when others then ok := true; end;
  if not ok then raise exception '4: cancelar sin motivo debe fallar'; end if;
  perform cancel_event(v_ev, 'Lluvia');
  -- Publicación con fotos: la ruta debe ser del autor
  ok := false; begin perform create_post('general', null, null, 'Hola', '[{"path":"otro/muro/00000000-0000-0000-0000-000000000000.jpg"}]'); exception when others then ok := true; end;
  if not ok then raise exception '4: aceptó una foto de otra persona'; end if;
  v_post := create_post('general', null, null, '', jsonb_build_array(jsonb_build_object('path', v_admin || '/muro/00000000-0000-0000-0000-000000000001.jpg', 'alt', 'Foto')));
  r := get_wall_posts('general', null, null, null, null, 5);
  if (r->0->>'content') <> '' or jsonb_array_length(r->0->'images') <> 1 then raise exception '4: la publicación solo de fotos no se ve bien'; end if;
  if not fn_can_read_community_object(v_admin || '/muro/00000000-0000-0000-0000-000000000001.jpg') then raise exception '4: el autor no ve su foto'; end if;
  execute 'reset role';
  select count(*) into n from notifications where kind = 'event_cancel' and user_id = v_miembro;
  if n <> 1 then raise exception '4: el miembro debió recibir el aviso de cancelación'; end if;
  select count(*) into n from notifications where kind = 'post' and user_id = v_miembro;
  if n < 1 then raise exception '4: el miembro debió recibir el aviso de la publicación'; end if;

  -- 5. Fotos: el miembro ve la foto publicada; quien cursa no
  perform set_config('request.jwt.claims', json_build_object('sub', v_miembro, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  if not fn_can_read_community_object(v_admin || '/muro/00000000-0000-0000-0000-000000000001.jpg') then raise exception '5: el miembro no ve la foto'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_part, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  if fn_can_read_community_object(v_admin || '/muro/00000000-0000-0000-0000-000000000001.jpg') then raise exception '5: quien cursa ve una foto del muro general'; end if;
  execute 'reset role';

  -- 6. anon no ejecuta nada nuevo
  foreach procedure_as in array array['list_events(boolean, integer)','get_event(uuid)','save_event(uuid, text, text, timestamptz, timestamptz, text, uuid, text)',
    'rsvp_event(uuid, boolean)','list_leaders()','save_push_subscription(text, text, text, text)','get_push_config()','create_post(wall_kind, uuid, integer, text, jsonb)'] loop
    if has_function_privilege('anon', 'public.' || procedure_as, 'execute') then raise exception '6: anon puede ejecutar %', procedure_as; end if;
  end loop;
  if has_table_privilege('authenticated', 'public.events', 'select') or has_table_privilege('authenticated', 'public.push_subscriptions', 'select') then
    raise exception '6: las tablas nuevas deben ser solo por RPC';
  end if;
  raise notice 'PRUEBA 05 OK';
end $$;
rollback;
