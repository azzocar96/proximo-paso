'use client';
import { useState, useTransition } from 'react';
import { enroll, withdraw } from '@/lib/actions/course';
import { Alert } from '@/components/ui/Alert';

export function EnrollButton({ cycleId }: { cycleId: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  return (
    <div className="space-y-2">
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
      {!msg?.success && (
        <button className="btn-primary w-full" disabled={pending}
          onClick={() => start(async () => setMsg(await enroll(cycleId)))}>
          {pending ? 'Inscribiéndote…' : 'Inscribirme'}
        </button>
      )}
    </div>
  );
}

export function WithdrawButton({ enrollmentId }: { enrollmentId: string }) {
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confirm) return <button className="text-sm text-red-600 underline py-2" onClick={() => setConfirm(true)}>Retirarme del curso</button>;
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-3 space-y-2 text-sm">
      <p>Si te retiras, <b>no podrás volver a este ciclo por tu cuenta</b>: para eso tendrás que hablar con quien administra el curso. Cuando abra el próximo ciclo, podrás inscribirte en él.</p>
      {error && <Alert kind="error">{error}</Alert>}
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-secondary" disabled={pending} onClick={() => setConfirm(false)}>Seguir en el curso</button>
        <button className="btn-danger" disabled={pending}
          onClick={() => start(async () => { const r = await withdraw(enrollmentId); if (r?.error) setError(r.error); else window.location.assign('/inicio'); })}>{pending ? 'Retirando…' : 'Sí, retirarme'}</button>
      </div>
    </div>
  );
}
