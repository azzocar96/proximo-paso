/* Próximo Paso — service worker.
 * Solo notificaciones: no guarda páginas en caché (así nadie ve una versión
 * vieja de la app después de una actualización).
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (_) { d = { body: event.data && event.data.text() }; }
  const titulo = d.title || 'Próximo Paso';
  const opciones = {
    body: d.body || '',
    icon: '/icon-192.png',
    badge: '/badge-96.png',
    tag: d.tag || undefined,
    renotify: Boolean(d.tag),
    data: { url: d.url || '/notificaciones' },
    lang: 'es',
  };
  const tareas = [self.registration.showNotification(titulo, opciones)];
  // Número en el ícono de la app (iPhone instalada, Android y escritorio que lo soporten).
  if (typeof d.unread === 'number' && self.navigator && self.navigator.setAppBadge) {
    tareas.push((d.unread > 0 ? self.navigator.setAppBadge(d.unread) : self.navigator.clearAppBadge()).catch(() => {}));
  }
  event.waitUntil(Promise.all(tareas));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino = new URL((event.notification.data && event.notification.data.url) || '/notificaciones', self.location.origin);
  if (destino.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of abiertas) {
      if (new URL(c.url).origin === self.location.origin) {
        await c.focus();
        if ('navigate' in c) return c.navigate(destino.href);
        return;
      }
    }
    return self.clients.openWindow(destino.href);
  })());
});
