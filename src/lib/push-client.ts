'use client';
// Notificaciones en el teléfono (Web Push) del lado del navegador.
// iPhone: solo funcionan con la app añadida a la pantalla de inicio (iOS 16.4+)
// y el permiso solo se puede pedir tras un toque de la persona.
import { guardarSuscripcion, quitarSuscripcion } from '@/lib/actions/comunidad';

export type EstadoPush = {
  soportado: boolean;       // el navegador tiene Push + Service Worker + Notification
  ios: boolean;
  instalada: boolean;       // abierta desde la pantalla de inicio
  permiso: NotificationPermission | 'no-soportado';
};

export function estadoPush(): EstadoPush {
  if (typeof window === 'undefined') return { soportado: false, ios: false, instalada: false, permiso: 'no-soportado' };
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const instalada = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  const soportado = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  return { soportado, ios, instalada, permiso: soportado ? Notification.permission : 'no-soportado' };
}

function claveBytes(base64: string): Uint8Array {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const b = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

export async function registrarSW(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return await navigator.serviceWorker.ready;
  } catch (e) {
    console.error('[push/sw]', e);
    return null;
  }
}

function aPlano(sub: PushSubscription) {
  const j = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  return { endpoint: j.endpoint ?? sub.endpoint, p256dh: j.keys?.p256dh ?? '', auth: j.keys?.auth ?? '' };
}

/** Pide permiso (llamar SOLO desde un toque), suscribe este teléfono y lo guarda. */
export async function activarPush(publicKey: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const e = estadoPush();
  if (!e.soportado) {
    return { ok: false, error: e.ios && !e.instalada
      ? 'En iPhone primero añade la app a tu pantalla de inicio (Compartir → «Añadir a pantalla de inicio») y ábrela desde ahí.'
      : 'Este navegador no permite notificaciones. Prueba con Chrome en Android o con la app instalada en iPhone.' };
  }
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') {
    return { ok: false, error: 'No diste permiso. Puedes activarlo en los ajustes de notificaciones de tu teléfono, en Próximo Paso.' };
  }
  const reg = await registrarSW();
  if (!reg) return { ok: false, error: 'No pudimos preparar las notificaciones en este teléfono. Cierra y abre la app e inténtalo otra vez.' };
  try {
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveBytes(publicKey) as BufferSource });
    const r = await guardarSuscripcion(aPlano(sub), navigator.userAgent);
    if (r?.error) return { ok: false, error: r.error };
    return { ok: true };
  } catch (err) {
    console.error('[push/subscribe]', err);
    return { ok: false, error: 'No pudimos activar las notificaciones. Revisa tu conexión e inténtalo otra vez.' };
  }
}

export async function desactivarPush(): Promise<void> {
  const reg = await registrarSW();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await quitarSuscripcion(sub.endpoint);
  await sub.unsubscribe().catch(() => undefined);
}

/** ¿Este teléfono ya está suscrito? */
export async function suscrito(): Promise<boolean> {
  if (!estadoPush().soportado) return false;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return Boolean(await reg?.pushManager.getSubscription());
}

/**
 * Al abrir la app: registra el service worker, borra el número del ícono y, si
 * el permiso ya estaba dado, vuelve a guardar (o crea) la suscripción de este
 * teléfono. Así quien aceptó una vez queda configurado sin volver a tocar nada.
 */
export async function sincronizarPush(publicKey: string | null | undefined): Promise<void> {
  const reg = await registrarSW();
  (navigator as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => undefined);
  if (!reg || !publicKey || !estadoPush().soportado || Notification.permission !== 'granted') return;
  try {
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveBytes(publicKey) as BufferSource });
    await guardarSuscripcion(aPlano(sub), navigator.userAgent);
  } catch (e) {
    console.error('[push/sync]', e);
  }
}
