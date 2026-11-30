// Función de borde «send-push» (Supabase, Deno).
// La llama la base (pg_net, migración 045) cada vez que nace una fila en
// `notifications`. Respeta las categorías que la persona silenció y envía a
// todos sus teléfonos; borra las suscripciones que el teléfono ya no acepta.
//
// Secretos de la función (Supabase → Edge Functions → Secrets), nunca en el repo:
//   PUSH_HOOK_SECRET   el mismo valor que el secreto `push_hook_secret` del Vault
//   VAPID_PUBLIC_KEY   la misma que app_settings.push.public_key
//   VAPID_PRIVATE_KEY  solo aquí
//   VAPID_SUBJECT      mailto:proximopaso01@gmail.com
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.
// Se despliega con verify_jwt = false: la protege PUSH_HOOK_SECRET.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

// Mismo mapa que src/lib/notif.ts (si cambias uno, cambia el otro).
function categoriaDe(kind: string): string {
  if (kind === 'message') return 'mensajes';
  if (kind === 'announcement') return 'avisos';
  if (kind.startsWith('event')) return 'eventos';
  if (kind === 'post' || kind === 'comment') return 'comunidad';
  if (kind === 'ministry' || kind.startsWith('request') || kind === 'role' || kind === 'speaker') return 'ministerios';
  return 'curso';
}

const env = (k: string) => Deno.env.get(k) ?? '';

webpush.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:proximopaso01@gmail.com', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));

function iguales(a: string, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Método no permitido', { status: 405 });
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!iguales(token, env('PUSH_HOOK_SECRET'))) return new Response('No autorizado', { status: 401 });

  let id = '';
  try { id = String((await req.json())?.notification_id ?? ''); } catch { /* cuerpo inválido */ }
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Falta notification_id', { status: 400 });

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: n, error } = await db.from('notifications')
    .select('id,user_id,kind,title,body,link,pushed_at').eq('id', id).maybeSingle();
  if (error || !n) return new Response('No existe', { status: 404 });
  if (n.pushed_at) return Response.json({ ok: true, ya: true });

  const { data: prefs } = await db.from('notification_prefs').select('muted').eq('user_id', n.user_id).maybeSingle();
  if ((prefs?.muted ?? []).includes(categoriaDe(n.kind))) {
    await db.from('notifications').update({ pushed_at: new Date().toISOString() }).eq('id', id);
    return Response.json({ ok: true, silenciada: true });
  }

  const [{ data: subs }, { count: unread }] = await Promise.all([
    db.from('push_subscriptions').select('id,endpoint,p256dh,auth,fail_count').eq('user_id', n.user_id),
    db.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', n.user_id).is('read_at', null),
  ]);

  // Solo rutas internas: un enlace a otro sitio nunca sale en una notificación.
  const url = typeof n.link === 'string' && n.link.startsWith('/') && !n.link.startsWith('//') ? n.link : '/notificaciones';
  const payload = JSON.stringify({ title: n.title, body: n.body ?? '', url, tag: `${n.kind}:${url}`, unread: unread ?? 0 });

  let enviados = 0;
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload,
        { TTL: 60 * 60 * 24, urgency: n.kind === 'message' || n.kind.startsWith('event') ? 'high' : 'normal' });
      enviados++;
      await db.from('push_subscriptions').update({ last_used_at: new Date().toISOString(), fail_count: 0 }).eq('id', s.id);
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode ?? 0;
      // 404/410: el teléfono ya no tiene esa suscripción (desinstaló, bloqueó, cambió de navegador).
      if (status === 404 || status === 410 || (s.fail_count ?? 0) >= 4) {
        await db.from('push_subscriptions').delete().eq('id', s.id);
      } else {
        await db.from('push_subscriptions').update({ fail_count: (s.fail_count ?? 0) + 1 }).eq('id', s.id);
      }
      console.error('[send-push]', status, (e as Error).message);
    }
  }));
  await db.from('notifications').update({ pushed_at: new Date().toISOString() }).eq('id', id);
  return Response.json({ ok: true, enviados, suscripciones: (subs ?? []).length });
});
