-- 039 — La app se muda a su dominio propio (comprado el 27-nov-2026 en Netlify).
-- Los enlaces que arma la base (autorización del representante) leen `site_url`.
-- La dirección vieja (proximo-paso.netlify.app) sigue respondiendo y Netlify la
-- redirige al dominio principal, así que los enlaces ya enviados no se rompen.
update app_settings
   set value = '"https://proximopasofl.com"'::jsonb
 where key = 'site_url';
