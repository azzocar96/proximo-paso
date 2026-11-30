'use client';
import { useEffect, useState, useTransition } from 'react';
import { BellRing, BellOff, Share, PlusSquare } from 'lucide-react';
import { CATEGORIAS } from '@/lib/notif';
import { guardarPreferencias } from '@/lib/actions/comunidad';
import { activarPush, desactivarPush, estadoPush, suscrito, registrarSW, type EstadoPush } from '@/lib/push-client';
import { Alert } from '@/components/ui/Alert';

export function AjustesPush({ disponible, publicKey, silenciadasInicial }: {
  disponible: boolean; publicKey: string | null; silenciadasInicial: string[];
}) {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [activo, setActivo] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [silenciadas, setSilenciadas] = useState<string[]>(silenciadasInicial);
  const [pending, start] = useTransition();

  useEffect(() => {
    setEstado(estadoPush());
    suscrito().then(setActivo);
  }, []);

  const encender = () => start(async () => {
    setMsg(null);
    if (!publicKey) return;
    const r = await activarPush(publicKey);
    setEstado(estadoPush());
    if (!r.ok) { setMsg({ error: r.error }); return; }
    setActivo(true);
    // Una de muestra, en el momento, para que la persona vea cómo llegan.
    const reg = await registrarSW();
    await reg?.showNotification('¡Listo! Así te llegarán los avisos', {
      body: 'Eventos, mensajes y lo importante de tu curso.', icon: '/icon-192.png', badge: '/badge-96.png', tag: 'prueba',
    }).catch(() => undefined);
    setMsg({ success: 'Notificaciones activadas en este teléfono.' });
  });

  const apagar = () => start(async () => {
    setMsg(null);
    await desactivarPush();
    setActivo(false);
    setMsg({ success: 'Este teléfono ya no recibirá notificaciones.' });
  });

  const alternar = (key: string) => {
    const nuevas = silenciadas.includes(key) ? silenciadas.filter((k) => k !== key) : [...silenciadas, key];
    const antes = silenciadas;
    setSilenciadas(nuevas);
    start(async () => {
      const r = await guardarPreferencias(nuevas);
      if (r?.error) { setSilenciadas(antes); setMsg({ error: r.error }); }
    });
  };

  if (!estado) return null;
  const iosSinInstalar = estado.ios && !estado.instalada;

  return (
    <div className="space-y-6">
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}

      <section className="space-y-3">
        <h2 className="font-bold">Este teléfono</h2>
        {!disponible ? (
          <p className="text-sm text-gray-600">Las notificaciones en el teléfono todavía se están preparando. Mientras tanto, todo llega a la campana de la app.</p>
        ) : iosSinInstalar ? (
          <div className="space-y-2 text-sm text-gray-700">
            <p>En iPhone, las notificaciones funcionan con la app en tu pantalla de inicio:</p>
            <ol className="space-y-2">
              <li className="flex gap-2"><Share className="w-4 h-4 mt-0.5 shrink-0 text-brand-700" aria-hidden /> En Safari, toca <b>Compartir</b>.</li>
              <li className="flex gap-2"><PlusSquare className="w-4 h-4 mt-0.5 shrink-0 text-brand-700" aria-hidden /> Elige <b>Añadir a pantalla de inicio</b>.</li>
              <li className="flex gap-2"><BellRing className="w-4 h-4 mt-0.5 shrink-0 text-brand-700" aria-hidden /> Abre Próximo Paso desde el ícono y vuelve aquí.</li>
            </ol>
          </div>
        ) : !estado.soportado ? (
          <p className="text-sm text-gray-600">Este navegador no permite notificaciones. Usa Chrome en Android, o la app instalada en iPhone.</p>
        ) : estado.permiso === 'denied' ? (
          <p className="text-sm text-gray-700">Bloqueaste las notificaciones de Próximo Paso. Para volver a recibirlas, actívalas en los ajustes de notificaciones de tu teléfono (o del navegador) y vuelve aquí.</p>
        ) : activo ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-gray-700 inline-flex items-center gap-2"><BellRing className="w-4 h-4 text-green-700" aria-hidden /> Activadas</p>
            <button onClick={apagar} disabled={pending} className="btn-secondary !py-2.5 text-sm inline-flex items-center gap-1.5">
              <BellOff className="w-4 h-4" aria-hidden /> Desactivar
            </button>
          </div>
        ) : (
          <button onClick={encender} disabled={pending} className="btn-primary w-full inline-flex items-center justify-center gap-2">
            <BellRing className="w-4 h-4" aria-hidden /> {pending ? 'Activando…' : 'Activar notificaciones'}
          </button>
        )}
      </section>

      <section className="space-y-1">
        <h2 className="font-bold">Qué te avisamos</h2>
        <p className="text-sm text-gray-600 pb-2">Vale para todos tus teléfonos.</p>
        <ul className="divide-y divide-gray-100 border-y border-gray-100">
          {CATEGORIAS.map((c) => {
            const on = !silenciadas.includes(c.key);
            return (
              <li key={c.key}>
                <label className="flex items-center gap-4 py-3.5 cursor-pointer">
                  <span className="flex-1 min-w-0">
                    <span className="block font-medium">{c.titulo}</span>
                    <span className="block text-sm text-gray-500">{c.ayuda}</span>
                  </span>
                  <input type="checkbox" role="switch" aria-checked={on} checked={on} onChange={() => alternar(c.key)}
                    className="peer sr-only" />
                  <span aria-hidden className={`relative w-11 h-6 shrink-0 rounded-full transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-700 peer-focus-visible:ring-offset-2 ${on ? 'bg-brand-700' : 'bg-gray-300'}`}>
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-150 ease-out ${on ? 'translate-x-5' : ''}`} />
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
