'use client';
import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { BellRing, X } from 'lucide-react';
import { activarPush, estadoPush, suscrito } from '@/lib/push-client';

const LLAVE = 'pp_avisos_oculto';

// Invitación de un toque para activar las notificaciones. El teléfono exige que
// la persona toque algo para dar el permiso: esto es lo más cerca de «ya
// configurado» que permite iPhone y Android.
export function ActivarAvisos({ publicKey }: { publicKey: string | null }) {
  const [ver, setVer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!publicKey) return;
    try { if (localStorage.getItem(LLAVE)) return; } catch { /* se muestra igual */ }
    const e = estadoPush();
    if (!e.soportado || e.permiso !== 'default') return;
    suscrito().then((s) => setVer(!s));
  }, [publicKey]);

  if (!ver || !publicKey) return null;
  const cerrar = () => { setVer(false); try { localStorage.setItem(LLAVE, '1'); } catch { /* nada */ } };
  return (
    <div className="card !py-3 space-y-2 border-brand-200/60 bg-brand-50/40">
      <div className="flex items-center gap-3">
        <span className="w-9 h-9 rounded-xl bg-white border border-brand-100 inline-flex items-center justify-center shrink-0">
          <BellRing className="w-4 h-4 text-brand-700" aria-hidden />
        </span>
        <div className="text-sm min-w-0 flex-1">
          <p className="font-semibold">Recibe los avisos en tu teléfono</p>
          <p className="text-gray-600">Eventos, mensajes y tu curso, aunque la app esté cerrada.</p>
        </div>
        <button onClick={cerrar} aria-label="Ahora no" className="p-2 -m-1 text-gray-500 hover:text-gray-700 shrink-0"><X className="w-4 h-4" aria-hidden /></button>
      </div>
      {error && <p className="text-sm text-red-700">{error} <Link href="/notificaciones/ajustes" className="underline">Ver ayuda</Link></p>}
      <button disabled={pending} className="btn-primary w-full"
        onClick={() => start(async () => {
          const r = await activarPush(publicKey);
          if (r.ok) setVer(false); else setError(r.error);
        })}>
        {pending ? 'Activando…' : 'Activar notificaciones'}
      </button>
    </div>
  );
}
