-- ============================================================
-- PRUEBA 04 — "Hoy" es el día de la iglesia, no el de UTC (034 + 035)
-- ============================================================
-- Termina en ROLLBACK: no deja nada en la base (tampoco los cambios de ajustes).
-- 034: para ver la diferencia sin esperar a las 7 PM, pone church_timezone en
--      una zona donde YA es mañana (UTC+14). Un ciclo cuyo Paso 1 es "hoy en
--      UTC" = "ayer en la iglesia" tiene que rechazar la inscripción.
-- 035: con qr_solo_el_dia encendido, una clase sin fecha NO abre QR; con el
--      ajuste apagado, abre como antes.
-- El resultado sale en la tabla final (el conector de Supabase no muestra los
-- raise notice): todas las filas tienen que decir ok = true.

begin;
set local statement_timeout = '30s';
create temp table _r(paso text, ok boolean, detalle text) on commit drop;
grant all on _r to authenticated;

do $t$
declare v_user uuid := gen_random_uuid(); v_c1 uuid; v_c2 uuid; v_c3 uuid; s_null uuid; s_hoy uuid; s_man uuid;
        v_hoy_ny date := (now() at time zone 'America/New_York')::date; v_utc date := current_date;
        -- «Ayer» en Kiritimati (UTC+14), calculado allí: current_date solo es su ayer después de las 10:00 UTC.
        v_ayer_kir date := (now() at time zone 'Pacific/Kiritimati')::date - 1;
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (v_user,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','prueba.04.'||v_user||'@example.invalid','',now(),
          '{"provider":"email","providers":["email"]}'::jsonb,
          jsonb_build_object('first_name','Prueba','last_name','Fechas','phone','4070000004','birth_date','1990-01-01','privacy_consent',true),now(),now());

  -- 034-A
  update app_settings set value = to_jsonb('Pacific/Kiritimati'::text) where key = 'church_timezone';
  insert into course_cycles (name,status,registration_start,registration_end,location_name)
  values ('PRUEBA 04 A','registration_open',now()-interval '1 day',now()+interval '5 days','P') returning id into v_c1;
  insert into course_sessions (cycle_id,step_number,name,session_date) values (v_c1,1,'Paso 1',v_ayer_kir);
  -- 034-B
  insert into course_cycles (name,status,registration_start,registration_end,location_name)
  values ('PRUEBA 04 B','registration_open',now()-interval '1 day',now()+interval '5 days','P') returning id into v_c2;
  insert into course_sessions (cycle_id,step_number,name,session_date) values (v_c2,1,'Paso 1',v_hoy_ny);

  perform set_config('request.jwt.claims', jsonb_build_object('sub',v_user,'role','authenticated')::text, true);
  set local role authenticated;
  begin perform enroll_in_cycle(v_c1); insert into _r values ('034-A zona UTC+14: el Paso 1 fue ayer en la iglesia', false, 'se inscribió (¿034 sin aplicar?)');
  exception when others then insert into _r values ('034-A zona UTC+14: el Paso 1 fue ayer en la iglesia', position('ya empezó' in sqlerrm) > 0, sqlerrm); end;
  reset role;
  update app_settings set value = to_jsonb('America/New_York'::text) where key = 'church_timezone';
  set local role authenticated;
  begin perform enroll_in_cycle(v_c2); insert into _r values ('034-B Orlando: el Paso 1 es hoy, sí inscribe', true, 'inscrito');
  exception when others then insert into _r values ('034-B Orlando: el Paso 1 es hoy, sí inscribe', false, sqlerrm); end;
  reset role;

  -- 035
  update app_settings set value = 'true'::jsonb where key = 'qr_solo_el_dia';
  insert into course_cycles (name,status,location_name) values ('PRUEBA 04 C','active','P') returning id into v_c3;
  insert into course_sessions (cycle_id,step_number,name,session_date) values (v_c3,1,'Paso 1',null) returning id into s_null;
  insert into course_sessions (cycle_id,step_number,name,session_date) values (v_c3,2,'Paso 2',v_hoy_ny) returning id into s_hoy;
  insert into course_sessions (cycle_id,step_number,name,session_date) values (v_c3,3,'Paso 3',v_hoy_ny + 1) returning id into s_man;
  insert into cycle_coordinators (cycle_id,user_id) values (v_c3,v_user);
  set local role authenticated;
  begin perform open_attendance(s_null, 5); insert into _r values ('035 sin fecha, ajuste encendido: no abre', false, 'abrió (¿035 sin aplicar?)');
  exception when others then insert into _r values ('035 sin fecha, ajuste encendido: no abre', position('no tiene fecha' in sqlerrm) > 0, sqlerrm); end;
  begin perform open_attendance(s_man, 5); insert into _r values ('035 mañana, ajuste encendido: no abre', false, 'abrió');
  exception when others then insert into _r values ('035 mañana, ajuste encendido: no abre', position('solo se abre ese mismo día' in sqlerrm) > 0, sqlerrm); end;
  begin perform open_attendance(s_hoy, 5); insert into _r values ('035 hoy, ajuste encendido: abre', true, 'abrió');
  exception when others then insert into _r values ('035 hoy, ajuste encendido: abre', false, sqlerrm); end;
  reset role;
  update app_settings set value = 'false'::jsonb where key = 'qr_solo_el_dia';
  set local role authenticated;
  begin perform open_attendance(s_null, 5); insert into _r values ('035 sin fecha, ajuste apagado: abre como antes', true, 'abrió');
  exception when others then insert into _r values ('035 sin fecha, ajuste apagado: abre como antes', false, sqlerrm); end;
  reset role;
end $t$;

select * from _r;
rollback;
