'use client';
import { useEffect } from 'react';
import { sincronizarPush } from '@/lib/push-client';

const LLAVE = 'pp_push_sync';

// Sin interfaz: en cada sesión del navegador registra el service worker, borra
// el número del ícono y mantiene viva la suscripción de este teléfono.
export function PushBootstrap({ config }: { config: { enabled?: boolean; public_key?: string | null } | null }) {
  useEffect(() => {
    const key = config?.enabled ? config.public_key : null;
    let hecho = false;
    try { hecho = sessionStorage.getItem(LLAVE) === (key ?? 'sin-clave'); } catch { /* sin almacenamiento */ }
    if (hecho) {
      (navigator as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => undefined);
      return;
    }
    sincronizarPush(key).finally(() => { try { sessionStorage.setItem(LLAVE, key ?? 'sin-clave'); } catch { /* nada */ } });
  }, [config?.enabled, config?.public_key]);
  return null;
}
