'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, XCircle } from 'lucide-react';
import { marcarVoy, cancelarEvento } from '@/lib/actions/comunidad';
import { pedirMotivo } from '@/lib/pedir-motivo';
import { Alert } from '@/components/ui/Alert';

export function BotonVoy({ id, voyInicial, cuantosInicial }: { id: string; voyInicial: boolean; cuantosInicial: number }) {
  const [voy, setVoy] = useState(voyInicial);
  const [cuantos, setCuantos] = useState(cuantosInicial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cambiar = () => {
    const nuevo = !voy;
    // Optimista: responde al toque y se corrige si el servidor dice otra cosa.
    setVoy(nuevo); setCuantos((c) => Math.max(0, c + (nuevo ? 1 : -1))); setError(null);
    start(async () => {
      const r = await marcarVoy(id, nuevo);
      if (r.error) { setVoy(!nuevo); setCuantos((c) => Math.max(0, c + (nuevo ? -1 : 1))); setError(r.error); return; }
      setVoy(Boolean(r.i_am_going)); setCuantos(r.going_count ?? 0);
    });
  };
  return (
    <div className="space-y-2">
      {error && <Alert kind="error">{error}</Alert>}
      <button onClick={cambiar} disabled={pending} aria-pressed={voy}
        className={voy ? 'btn-secondary w-full !border-green-300 !text-green-800 !bg-green-50' : 'btn-primary w-full'}>
        {voy ? <><Check className="w-4 h-4" aria-hidden /> Voy · toca para cancelar</> : 'Voy'}
      </button>
      <p className="text-sm text-gray-600 text-center" aria-live="polite">
        {cuantos === 0 ? 'Sé la primera persona en confirmar.' : `${cuantos} ${cuantos === 1 ? 'persona va' : 'personas van'}.`}
      </p>
    </div>
  );
}

export function CancelarEvento({ id }: { id: string }) {
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <button disabled={pending} className="btn-secondary inline-flex items-center gap-2 !text-red-700"
        onClick={async () => {
          const motivo = await pedirMotivo('¿Por qué se cancela?', {
            ayuda: 'Se lo avisamos a quienes marcaron «Voy».', minimo: 3, boton: 'Cancelar evento', peligro: true,
          });
          if (!motivo) return;
          start(async () => { const r = await cancelarEvento(id, motivo); setMsg(r); if (r?.success) router.refresh(); });
        }}>
        <XCircle className="w-4 h-4" aria-hidden /> Cancelar evento
      </button>
      {msg?.error && <div className="w-full"><Alert kind="error">{msg.error}</Alert></div>}
    </>
  );
}
