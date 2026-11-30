-- ============================================================
-- 046 — Claves de las notificaciones generadas dentro de Supabase
-- ============================================================
-- Ninguna clave pasa por una persona, un chat o un archivo:
--   · el secreto del gancho (base → send-push) se crea aquí, al azar, en el Vault;
--   · el par VAPID lo genera la función send-push la primera vez que arranca y
--     lo guarda con fn_push_store_vapid (solo service_role). La pública queda en
--     app_settings.push.public_key (es pública por diseño); la privada, en el Vault.

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_hook_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_hook_secret',
                                'Autoriza a la base a llamar a la función send-push');
  end if;
end $$;

create or replace function fn_push_store_vapid(p_public text, p_private text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if p_public !~ '^[A-Za-z0-9_-]{80,100}$' or p_private !~ '^[A-Za-z0-9_-]{40,50}$' then
    raise exception 'Claves VAPID con formato inválido';
  end if;
  -- Solo la primera vez: si ya hay un par guardado, se devuelve ese (nunca se pisa).
  if not exists (select 1 from vault.secrets where name = 'vapid_private_key') then
    perform vault.create_secret(p_private, 'vapid_private_key', 'Clave privada VAPID de las notificaciones');
    update app_settings
       set value = jsonb_set(coalesce(value, '{}'::jsonb), '{public_key}', to_jsonb(p_public)), updated_at = now()
     where key = 'push';
  end if;
  return fn_push_server_config();
end $$;
revoke all on function fn_push_store_vapid(text, text) from public, anon, authenticated;
grant execute on function fn_push_store_vapid(text, text) to service_role;
