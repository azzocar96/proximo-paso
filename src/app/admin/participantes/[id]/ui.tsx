'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { overrideRequirement, suggestAssignment, setActiveMember, reactivateEnrollment, moveEnrollment } from '@/lib/actions/admin';
import { Alert } from '@/components/ui/Alert';
import { fmtDate, ENROLLMENT_LABEL } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/StatusBadge';

type Insc = { id: string; status: string; cycle_id: string; ciclo: string; cicloAbierto: boolean };

/**
 * Decisiones de Jesús (27-nov-2026): quien se retira no vuelve solo al mismo
 * ciclo, y pasar a alguien al ciclo siguiente lo decide quien administra.
 * Ambas cosas se hacen aquí, con motivo, y quedan en el historial de cambios.
 */
export function EnrollmentsPanel({ userId, inscripciones, ciclos }: {
  userId: string; inscripciones: Insc[]; ciclos: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const [abierto, setAbierto] = useState<{ id: string; accion: 'reactivar' | 'pasar' } | null>(null);
  const [motivo, setMotivo] = useState('');
  const [destino, setDestino] = useState('');
  const [conservar, setConservar] = useState(true);

  const activa = inscripciones.find((i) => !['withdrawn', 'cancelled'].includes(i.status));
  const abrir = (id: string, accion: 'reactivar' | 'pasar') => { setAbierto({ id, accion }); setMotivo(''); setDestino(''); setMsg(null); };

  function confirmar(i: Insc) {
    start(async () => {
      let r: { error?: string; success?: string } | null | undefined;
      try {
        r = abierto?.accion === 'reactivar'
          ? await reactivateEnrollment(i.id, userId, motivo)
          : await moveEnrollment(i.id, userId, destino, motivo, conservar);
      } catch { r = { error: 'No hay conexión: no se guardó. Intenta de nuevo cuando vuelva el internet.' }; }
      setMsg(r ?? null);
      if (r && !r.error) { setAbierto(null); router.refresh(); }
    });
  }

  return (
    <section className="card space-y-3 text-sm">
      <h2 className="font-bold">Inscripciones</h2>
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
      {inscripciones.length === 0 && <p className="text-gray-500">No se ha inscrito a ningún ciclo.</p>}
      <ul className="divide-y rounded-xl border border-gray-200">
        {inscripciones.map((i) => {
          const retirada = ['withdrawn', 'cancelled'].includes(i.status);
          const terminada = ['completed', 'certified'].includes(i.status);
          const puedeReactivar = retirada && i.cicloAbierto && !activa;
          const puedePasar = !terminada && (!retirada || !activa);
          const destinos = ciclos.filter((c) => c.id !== i.cycle_id);
          const aqui = abierto?.id === i.id;
          return (
            <li key={i.id} className="px-3 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-medium">{i.ciclo}</span>
                <StatusBadge status={i.status} label={ENROLLMENT_LABEL[i.status] ?? i.status} />
              </div>
              {!aqui && (puedeReactivar || puedePasar) && (
                <div className="flex gap-4 flex-wrap">
                  {puedeReactivar && (
                    <button className="text-brand-700 underline py-1" onClick={() => abrir(i.id, 'reactivar')}>Reactivar en este ciclo</button>
                  )}
                  {puedePasar && (
                    <button className="text-brand-700 underline py-1" onClick={() => abrir(i.id, 'pasar')}>Pasar a otro ciclo</button>
                  )}
                </div>
              )}
              {retirada && !i.cicloAbierto && !aqui && !activa && (
                <p className="text-xs text-gray-500">Este ciclo ya terminó: para que siga el curso, pásala a otro ciclo.</p>
              )}
              {aqui && (
                <div className="space-y-2 rounded-xl bg-gray-50 p-3">
                  {abierto!.accion === 'reactivar' ? (
                    <p className="text-xs text-gray-600">Vuelve a este mismo ciclo y conserva las clases que ya tenía marcadas.</p>
                  ) : destinos.length === 0 ? (
                    <p className="text-xs text-gray-600">No hay otro ciclo disponible. Crea el próximo ciclo en «Ciclos y clases» y vuelve aquí.</p>
                  ) : (
                    <>
                      <label className="label" htmlFor={`destino-${i.id}`}>Ciclo al que pasa</label>
                      <select id={`destino-${i.id}`} className="input" value={destino} onChange={(e) => setDestino(e.target.value)}>
                        <option value="">— Elige el ciclo —</option>
                        {destinos.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      <label className="flex items-start gap-3 py-1 cursor-pointer">
                        <input type="checkbox" className="w-5 h-5 shrink-0 mt-0.5" checked={conservar} onChange={(e) => setConservar(e.target.checked)} />
                        <span>Conservar los pasos que ya hizo<span className="block text-xs text-gray-500">Si lo desmarcas, empieza desde el Paso 1. El test y el Dream Team se conservan siempre.</span></span>
                      </label>
                    </>
                  )}
                  {(abierto!.accion === 'reactivar' || destinos.length > 0) && (
                    <input className="input" placeholder="Motivo (obligatorio, ej.: faltó al Paso 2 por viaje)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                  )}
                  <div className="flex gap-3 flex-wrap">
                    {(abierto!.accion === 'reactivar' || destinos.length > 0) && (
                      <button className="btn-primary !py-2" disabled={pending || motivo.trim().length < 5 || (abierto!.accion === 'pasar' && !destino)}
                        onClick={() => confirmar(i)}>
                        {pending ? 'Guardando…' : abierto!.accion === 'reactivar' ? 'Reactivar' : 'Pasar de ciclo'}
                      </button>
                    )}
                    <button className="btn-secondary !py-2" disabled={pending} onClick={() => setAbierto(null)}>Cancelar</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-gray-500">Quien se retira no puede volver solo al mismo ciclo: lo decides tú aquí. Todo queda en el historial de cambios.</p>
    </section>
  );
}

export function ActiveMemberToggle({ userId, active, since, approvedByName }: {
  userId: string; active: boolean; since: string | null; approvedByName: string | null;
}) {
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <section className="card space-y-2 text-sm">
      <h2 className="font-bold">Miembro activo</h2>
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
      <p>
        Estado actual: {active ? <span className="badge bg-green-100 text-green-800">Miembro activo</span> : <span className="badge bg-gray-100 text-gray-500">No es miembro activo</span>}
      </p>
      {active && since && (
        <p className="text-xs text-gray-500">
          Desde: {fmtDate(since)}{approvedByName ? ` · Aprobado por: ${approvedByName}` : ' · Automático (completó el curso)'}
        </p>
      )}
      <p className="text-xs text-gray-500">
        Un miembro activo ya no ve el curso desde cero y accede de una vez al muro general de la comunidad.
        Se otorga automáticamente al aprobar el certificado, o manualmente aquí.
      </p>
      <button className={active ? 'btn-secondary !py-2' : 'btn-primary !py-2'} disabled={pending}
        onClick={() => start(async () => { setMsg(await setActiveMember(userId, !active)); router.refresh(); })}>
        {active ? 'Quitar miembro activo' : 'Marcar como miembro activo'}
      </button>
    </section>
  );
}

export function OverridePanel({ enrollmentId }: { enrollmentId: string }) {
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [reason, setReason] = useState('');
  const [kind, setKind] = useState<'test' | 'dream_team'>('test');
  const [pending, start] = useTransition();
  return (
    <section className="card space-y-3 border-amber-200 bg-amber-50">
      <h2 className="font-bold text-sm">Excepción administrativa</h2>
      <p className="text-xs text-gray-600">Marca el test o el Dream Team como completados sin que el participante los haya hecho. Requiere motivo y queda registrado en auditoría.</p>
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
      <div className="flex flex-wrap gap-2">
        <select className="input !w-auto !py-2" value={kind} onChange={(e) => setKind(e.target.value as any)}>
          <option value="test">Test de personalidad</option>
          <option value="dream_team">Formulario Dream Team</option>
        </select>
        <input className="input flex-1 min-w-40" placeholder="Motivo (obligatorio)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <button className="btn-secondary !py-2" disabled={pending || reason.trim().length < 5}
          onClick={() => start(async () => setMsg(await overrideRequirement(enrollmentId, kind, reason)))}>
          Aplicar excepción
        </button>
      </div>
    </section>
  );
}

export function SuggestPanel({ userId, ministries }: { userId: string; ministries: { id: string; name: string }[] }) {
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [mid, setMid] = useState('');
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2 pt-2 border-t">
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
      <div className="flex gap-2">
        <select className="input" value={mid} onChange={(e) => setMid(e.target.value)}>
          <option value="">— Sugerir ministerio —</option>
          {ministries.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <button className="btn-secondary !py-2 shrink-0" disabled={pending || !mid}
          onClick={() => start(async () => setMsg(await suggestAssignment(mid, userId)))}>Sugerir</button>
      </div>
      <p className="text-xs text-gray-500">La sugerencia nunca es automática por el test: siempre la decide una persona.</p>
    </div>
  );
}
