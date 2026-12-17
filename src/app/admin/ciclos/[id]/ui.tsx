'use client';
import { useState, useTransition } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { useRouter } from 'next/navigation';
import { saveSession, assignCoordinatorById, removeCoordinator, setCycleStatus, archiveCycle, cancelAndRescheduleSession, createCertificationSession } from '@/lib/actions/admin';
import { Alert } from '@/components/ui/Alert';
import { fmtDate } from '@/lib/utils';

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button className="btn-primary !py-2" disabled={pending}>{pending ? 'Guardando…' : label}</button>;
}

export function SessionForm({ session, isAdmin = false }: { session: any; isAdmin?: boolean }) {
  const action = saveSession.bind(null, session.id);
  const [state, formAction] = useFormState(action, null);
  return (
    <form action={formAction} className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div><label className="label" htmlFor={`f-${session.id}`}>Fecha</label>
          <input className="input" id={`f-${session.id}`} type="date" name="session_date" defaultValue={session.session_date ?? ''} /></div>
        <div><label className="label" htmlFor={`hi-${session.id}`}>Empieza</label>
          <input className="input" id={`hi-${session.id}`} type="time" name="start_time" defaultValue={(session.start_time ?? '').slice(0, 5)} /></div>
        <div><label className="label" htmlFor={`hf-${session.id}`}>Termina</label>
          <input className="input" id={`hf-${session.id}`} type="time" name="end_time" defaultValue={(session.end_time ?? '').slice(0, 5)} /></div>
      </div>
      {/* Los campos se ocultan, no se desmontan: si no, no viajan en el formulario y se guardarían vacíos. */}
      <details className={isAdmin ? '' : 'hidden'}>
        <summary className="cursor-pointer text-sm text-gray-600 py-1">Más opciones (nombre, lugar y ubicación)</summary>
        <div className="space-y-3 pt-2">
          <div><label className="label">Nombre de la clase</label><input className="input" name="name" defaultValue={session.name} required /></div>
          <div><label className="label">Descripción (opcional)</label><textarea className="input" name="description" defaultValue={session.description ?? ''} /></div>
          <p className="text-xs text-gray-500">Lo de abajo solo se llena si ESTA clase es en otro sitio. Vacío = usa el lugar del ciclo.</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><label className="label">Lugar</label><input className="input" name="location_name" defaultValue={session.location_name ?? ''} placeholder="El del ciclo" /></div>
            <div><label className="label">Latitud</label><input className="input" type="number" step="any" name="latitude" defaultValue={session.latitude ?? ''} /></div>
            <div><label className="label">Longitud</label><input className="input" type="number" step="any" name="longitude" defaultValue={session.longitude ?? ''} /></div>
            <div><label className="label">Radio permitido (metros)</label><input className="input" type="number" name="allowed_radius_meters" defaultValue={session.allowed_radius_meters ?? ''} placeholder="El del ciclo" /></div>
            <div><label className="label">Precisión mínima del GPS (metros)</label><input className="input" type="number" name="min_accuracy_meters" defaultValue={session.min_accuracy_meters ?? 100} /></div>
          </div>
        </div>
      </details>
      {state?.error && <Alert kind="error">{state.error}</Alert>}
      {state?.success && <Alert kind="success">{state.success}</Alert>}
      <Submit label="Guardar" />
    </form>
  );
}

/** Abrir o cerrar inscripciones con un botón, en vez de un desplegable de estados. */
export function CycleStatusControls({ cycleId, status }: { cycleId: string; status: string }) {
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const ir = (nuevo: 'draft' | 'registration_open' | 'active' | 'completed', pregunta?: string) => {
    if (pregunta && !confirm(pregunta)) return;
    start(async () => { setMsg(await setCycleStatus(cycleId, nuevo)); router.refresh(); });
  };
  return (
    <div className="space-y-2">
      {status === 'draft' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2">
          <p className="text-sm text-amber-900">Este ciclo está guardado pero <b>todavía no se ve en la app</b>: nadie puede inscribirse.</p>
          <button className="btn-primary w-full" disabled={pending} onClick={() => ir('registration_open')}>{pending ? 'Abriendo…' : 'Abrir inscripciones'}</button>
        </div>
      )}
      {status === 'registration_open' && (
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary !py-2" disabled={pending} onClick={() => ir('active', '¿Cerrar las inscripciones? Los que ya se inscribieron siguen el curso con normalidad; nadie más podrá entrar.')}>Cerrar inscripciones</button>
        </div>
      )}
      {status === 'active' && (
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary !py-2" disabled={pending} onClick={() => ir('registration_open')}>Reabrir inscripciones</button>
          <button className="btn-secondary !py-2" disabled={pending} onClick={() => ir('completed', '¿Dar este ciclo por terminado? Deja de aparecer como ciclo en curso.')}>Marcar como terminado</button>
        </div>
      )}
      {status === 'completed' && (
        <button className="btn-secondary !py-2" disabled={pending} onClick={() => ir('active')}>Volver a ponerlo en curso</button>
      )}
      {status === 'archived' && (
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2">
          <p className="text-sm text-gray-700">Este ciclo está <b>archivado</b>: no se ve en la app y nadie puede inscribirse.</p>
          <button className="btn-secondary !py-2" disabled={pending} onClick={() => ir('draft')}>{pending ? 'Recuperando…' : 'Recuperar como borrador'}</button>
        </div>
      )}
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
    </div>
  );
}

/** Quitar un ciclo creado por error o que ya no se usa. No borra nada: se recupera desde «Archivados». */
export function ArchiveCycleForm({ cycleId, nombre, inscritos }: { cycleId: string; nombre: string; inscritos: number }) {
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  if (inscritos > 0) {
    return <p className="text-sm text-gray-600">{inscritos === 1 ? 'Hay 1 persona inscrita' : `Hay ${inscritos} personas inscritas`}. Para archivar el ciclo, primero pasa a cada una a otro ciclo o retírala desde su ficha («Ver», en la lista de inscritos).</p>;
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">Sale de la lista y de la app. No se borra nada: lo encuentras en Ciclos › Archivados y lo puedes recuperar.</p>
      <div><label className="label" htmlFor="motivo-archivar">Motivo (obligatorio)</label>
        <input className="input" id="motivo-archivar" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Ej: se creó por error, era una prueba…" /></div>
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      <button className="btn-secondary !py-2 !text-red-700" disabled={pending || reason.trim().length < 5}
        onClick={() => {
          if (!confirm(`¿Archivar «${nombre}»? Deja de verse en la app.`)) return;
          start(async () => {
            const res = await archiveCycle(cycleId, reason);
            if (res?.success) router.push('/admin/ciclos'); else setMsg(res);
          });
        }}>
        {pending ? 'Archivando…' : 'Archivar ciclo'}
      </button>
    </div>
  );
}

/** Quién atiende el ciclo: se elige de la lista de personas (antes había que escribir su correo exacto). */
export function CoordinatorPicker({ cycleId, candidatos, actuales }: {
  cycleId: string; candidatos: { id: string; nombre: string; email: string }[]; actuales: { id: string; nombre: string; email: string }[];
}) {
  const [elegido, setElegido] = useState('');
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-gray-100">
        {actuales.map((c) => (
          <li key={c.id} className="py-2 flex items-center justify-between gap-3">
            <span className="min-w-0"><span className="block font-medium truncate">{c.nombre}</span><span className="block text-xs text-gray-500 truncate">{c.email}</span></span>
            <button className="text-sm text-red-600 underline py-2 shrink-0" disabled={pending}
              onClick={() => { if (confirm(`¿Quitar a ${c.nombre} de este ciclo? Ya no podrá abrir su QR.`)) start(async () => { setMsg(await removeCoordinator(cycleId, c.id)); router.refresh(); }); }}>Quitar</button>
          </li>
        ))}
        {actuales.length === 0 && <li className="py-2 text-sm text-gray-500">Todavía no hay nadie.</li>}
      </ul>
      <div>
        <label className="label" htmlFor="quien-atiende">Agregar a alguien</label>
        <div className="flex gap-2">
          <select id="quien-atiende" className="input" value={elegido} onChange={(e) => setElegido(e.target.value)}>
            <option value="">— Elegir persona —</option>
            {candidatos.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {p.email}</option>)}
          </select>
          <button className="btn-primary !py-2 shrink-0" disabled={pending || !elegido}
            onClick={() => start(async () => { const r = await assignCoordinatorById(cycleId, elegido); setMsg(r); if (r?.success) setElegido(''); router.refresh(); })}>
            {pending ? 'Guardando…' : 'Agregar'}
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-1">Tiene que tener cuenta en la app. Si no aparece, pídele que se registre primero. Al agregarla queda como Servidor, sin más pasos.</p>
      </div>
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
    </div>
  );
}

export function RescheduleForm({ session }: { session: any }) {
  const [mode, setMode] = useState<'same_week' | 'next_week'>('same_week');
  const [newDate, setNewDate] = useState(session.session_date ?? '');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const canSubmit = reason.trim().length >= 5 && (mode === 'next_week' || !!newDate);
  return (
    <div className="space-y-2 border-t pt-3 mt-3">
      <p className="text-sm font-semibold text-gray-700">Si hay que mover la clase (lluvia, feriado…)</p>
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
      <div className="grid md:grid-cols-2 gap-3 text-sm">
        <div>
          <label className="label">Qué hacer</label>
          <select className="input" value={mode} onChange={(e) => setMode(e.target.value as any)}>
            <option value="same_week">Mover solo esta clase a otro día</option>
            <option value="next_week">Correr esta clase y las siguientes una semana</option>
          </select>
        </div>
        {mode === 'same_week' && (
          <div><label className="label">Nueva fecha</label>
            <input className="input" type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} /></div>
        )}
      </div>
      <div><label className="label">Motivo (obligatorio)</label>
        <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej: lluvia, feriado, emergencia…" /></div>
      <button className="btn-secondary !py-2 text-sm" disabled={pending || !canSubmit}
        onClick={() => start(async () => {
          const res = await cancelAndRescheduleSession(session.id, mode, mode === 'same_week' ? newDate : null, reason);
          setMsg(res);
          if (res?.success) { setReason(''); router.refresh(); }
        })}>
        {pending ? 'Guardando…' : mode === 'same_week' ? 'Mover esta clase' : 'Correr una semana'}
      </button>
      {mode === 'next_week' && (
        <p className="text-xs text-amber-700">Esto mueve esta sesión y todas las siguientes del ciclo +7 días, y la fecha de certificación si está definida.</p>
      )}
    </div>
  );
}

export function CertificationSessionForm({ cycleId, suggestedDate }: { cycleId: string; suggestedDate: string | null }) {
  const [date, setDate] = useState(suggestedDate ?? '');
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="card space-y-2 text-sm border-dashed">
      <p className="font-semibold">Clase aparte para entregar certificados (opcional)</p>
      <p className="text-xs text-gray-500">
        Si el ciclo cae en un mes de 5 domingos, la entrega de certificados es una 5ª sesión real
        (con su propia fecha y asistencia). Si son 4 domingos, no hace falta: el certificado se entrega en el Paso 4.
      </p>
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
      <div className="flex flex-wrap gap-2 items-end">
        <div><label className="label">Fecha (opcional)</label>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <button className="btn-secondary !py-2" disabled={pending}
          onClick={() => start(async () => {
            const res = await createCertificationSession(cycleId, date || null);
            setMsg(res);
            if (res?.success) router.refresh();
          })}>
          Crear clase de certificación
        </button>
      </div>
    </div>
  );
}

export function SuggestDateNote({ suggested, current }: { suggested: string; current: string | null }) {
  if (!suggested || suggested === current) return null;
  return (
    <p className="text-sm bg-brand-50 rounded-xl p-3 text-brand-800">
      Sugerencia de fecha de certificación: <b>{fmtDate(suggested)}</b>
      {' '}(5º domingo del mes de la última clase, o 1º domingo del mes siguiente).
      Si te sirve, úsala al crear la clase de certificación: nunca se aplica sola.
    </p>
  );
}
