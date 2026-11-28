'use client';
import { useState, useTransition } from 'react';
import { pedirMotivo } from '@/lib/pedir-motivo';
import { useRouter } from 'next/navigation';
import { manualAttendance, removeAttendance, approveAttendanceRequest, rejectAttendanceRequest } from '@/lib/actions/admin';
import { Alert } from '@/components/ui/Alert';
import { fmtDate } from '@/lib/utils';

/** Sin internet una acción lanza en vez de devolver error: aquí se convierte en un mensaje. */
async function conRed(f: () => Promise<{ error?: string; success?: string } | null | undefined>) {
  try { return (await f()) ?? null; } catch { return { error: "No hay conexión: no se guardó. Intenta de nuevo cuando vuelva el internet." }; }
}

/**
 * `soloEstaClase`: la versión del servidor de paso en /servicio/[id] (tanda C,
 * 27-nov-2026). Sin selector de clases ni enlace al QR: ya está en la pantalla
 * de esa clase, y la base solo le deja corregir las clases de su paso.
 */
export function AttendancePanel({ sessions, selectedId, todayId, records, enrolled, pendingRequests, soloEstaClase = false }: {
  sessions: any[]; selectedId: string | null; todayId?: string | null; records: any[]; enrolled: any[]; pendingRequests?: any[];
  soloEstaClase?: boolean;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('manual_admin');
  // Varias personas a la vez con un solo motivo: el Paso 1 del 8-nov se
  // registra de una vez, no escribiendo el motivo N veces.
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const attendedIds = new Set(records.map((r) => r.user_id));
  const absent = enrolled.filter((e) => !attendedIds.has(e.user_id));
  const validas = records.filter((r) => r.result === 'valid');
  const alternar = (id: string) => setElegidos((prev) => {
    const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n;
  });

  function registrar() {
    start(async () => {
      const ids = Array.from(elegidos);
      const fallos: string[] = [];
      const fallidos: string[] = [];
      let ok = 0;
      for (const id of ids) {
        let r: { error?: string } | null | undefined;
        try {
          r = await manualAttendance(selectedId!, id, reason.trim(), method);
        } catch {
          // Sin internet la acción lanza en vez de devolver error: antes se
          // perdía en silencio y la persona quedaba como "registrada".
          r = { error: 'sin conexión, no se guardó' };
        }
        if (r?.error) {
          const p = absent.find((e) => e.user_id === id)?.profiles;
          fallos.push(`${p?.first_name ?? ''} ${p?.last_name ?? ''}: ${r.error}`.trim());
          fallidos.push(id);
        } else ok++;
      }
      // Solo quedan marcados los que fallaron; el motivo se conserva.
      setElegidos(new Set(fallidos));
      setMsg(fallos.length
        ? { error: `Registradas ${ok} de ${ids.length}. No se pudo: ${fallos.join(' · ')}` }
        : { success: ok === 1 ? 'Asistencia registrada.' : `Listo: ${ok} asistencias registradas.` });
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {(pendingRequests ?? []).length > 0 && (
        <section className="card space-y-2 border-blue-200 bg-blue-50">
          <h2 className="font-bold">Solicitudes de confirmación pendientes ({pendingRequests!.length})</h2>
          <p className="text-xs text-gray-500">Participantes que olvidaron marcar su asistencia a tiempo y pidieron que se les confirme.</p>
          <ul className="divide-y text-sm">
            {pendingRequests!.map((r) => (
              <li key={r.id} className="py-2 space-y-1">
                <div className="flex justify-between flex-wrap gap-1">
                  <span className="font-medium">{r.profiles?.first_name} {r.profiles?.last_name}</span>
                  <span className="text-xs text-gray-500">
                    {r.course_sessions?.course_cycles?.name} · {r.course_sessions?.is_certification ? 'Certificación' : `Paso ${r.course_sessions?.step_number}`}
                    {r.course_sessions?.session_date ? ` (${fmtDate(r.course_sessions.session_date)})` : ''}
                  </span>
                </div>
                {r.request_note && <p className="text-gray-600 italic">"{r.request_note}"</p>}
                <div className="flex gap-3">
                  <button className="btn-primary !py-1 !px-3 text-xs" disabled={pending}
                    onClick={() => start(async () => { setMsg(await conRed(() => approveAttendanceRequest(r.id))); router.refresh(); })}>
                    Aprobar
                  </button>
                  <button className="text-red-600 underline text-xs" disabled={pending} onClick={async () => {
                    const motivo = await pedirMotivo('¿Por qué rechazas esta solicitud?', { boton: 'Rechazar', peligro: true });
                    if (!motivo) return;
                    start(async () => { setMsg(await conRed(() => rejectAttendanceRequest(r.id, motivo))); router.refresh(); });
                  }}>
                    Rechazar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!soloEstaClase && <div>
        <label className="label" htmlFor="sesion">Clase</label>
        <select id="sesion" className="input md:max-w-md" value={selectedId ?? ''} onChange={(e) => { setElegidos(new Set()); setMsg(null); router.push(`/admin/asistencia?sesion=${e.target.value}`); }}>
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id === todayId ? 'HOY · ' : ''}{s.course_cycles?.name} · {s.is_certification ? 'Certificación' : `Paso ${s.step_number}`} {s.session_date ? `(${fmtDate(s.session_date)})` : '(sin fecha)'}
            </option>
          ))}
        </select>
        {selectedId && (
          <a href={`/admin/sesiones/${selectedId}/qr`} className="text-sm text-brand-700 underline inline-block mt-1">Ir al QR de esta clase</a>
        )}
      </div>}
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}

      <div className="grid md:grid-cols-2 gap-4">
        <section className="card">
          <h2 className="font-bold mb-2">Asistieron ({validas.length}){records.length > validas.length ? ` · ${records.length - validas.length} pendiente(s)` : ''}</h2>
          <ul className="divide-y text-sm max-h-96 overflow-auto">
            {records.map((r) => (
              <li key={r.id} className="py-2">
                <div className="flex justify-between">
                  <span>{r.profiles?.first_name} {r.profiles?.last_name}</span>
                  <button className="text-red-600 underline text-xs" disabled={pending} onClick={async () => {
                    const motivo = await pedirMotivo('¿Por qué eliminas esta asistencia?', { boton: 'Eliminar', peligro: true });
                    if (!motivo) return;
                    start(async () => { setMsg(await conRed(() => removeAttendance(selectedId!, r.user_id, motivo))); router.refresh(); });
                  }}>Eliminar</button>
                </div>
                <p className="text-xs text-gray-500">
                  {r.result === 'pending_approval' ? 'PENDIENTE: la pidió el participante; apruébala arriba, en "Solicitudes de confirmación".'
                    : r.method === 'qr_geolocation' ? `QR · a ${r.distance_meters ?? '?'} m (GPS ±${r.accuracy_meters ?? '?'} m)`
                    : r.method === 'self_reported' ? `Solicitada por el participante, aprobada${r.manual_reason ? `: ${r.manual_reason}` : ''}`
                    : `${({ manual_admin: 'Registrada a mano', makeup: 'Clase de reposición', imported: 'Importada' } as Record<string, string>)[r.method] ?? 'A mano'}${r.manual_reason ? `: ${r.manual_reason}` : ''}`}
                </p>
              </li>
            ))}
            {records.length === 0 && <li className="py-2 text-gray-500">Sin registros.</li>}
          </ul>
        </section>

        <section className="card space-y-3">
          <h2 className="font-bold">Registrar manualmente</h2>
          <p className="text-xs text-gray-500">Marca a quienes asistieron y no quedaron registrados ({absent.length} sin registro). Toda asistencia manual lleva motivo y queda en auditoría.</p>
          {absent.length === 0
            ? <p className="text-sm text-gray-500">Todos los inscritos tienen registro en esta clase.</p>
            : <ul className="divide-y rounded-xl border border-gray-200">
                {absent.map((e) => (
                  <li key={e.user_id}>
                    <label className="flex items-center gap-3 px-3 py-3 text-sm cursor-pointer">
                      <input type="checkbox" className="w-5 h-5 shrink-0" checked={elegidos.has(e.user_id)} onChange={() => alternar(e.user_id)} />
                      <span>{e.profiles?.first_name} {e.profiles?.last_name}<span className="block text-xs text-gray-500">{e.profiles?.email}</span></span>
                    </label>
                  </li>
                ))}
              </ul>}
          {absent.length > 1 && (
            <button type="button" className="text-sm text-brand-700 underline" onClick={() =>
              setElegidos(elegidos.size === absent.length ? new Set() : new Set(absent.map((e) => e.user_id)))}>
              {elegidos.size === absent.length ? 'Desmarcar a todos' : 'Marcar a todos'}
            </button>
          )}
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Tipo de registro">
            <option value="manual_admin">Asistió a la clase (registro a mano)</option>
            <option value="makeup">Recuperó la clase en otra fecha</option>
            <option value="imported">Viene de una lista en papel</option>
          </select>
          <input className="input" placeholder="Motivo (obligatorio, ej.: el QR no se abrió ese día)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button className="btn-primary w-full" disabled={pending || elegidos.size === 0 || reason.trim().length < 5} onClick={registrar}>
            {pending ? 'Guardando…' : elegidos.size > 1 ? `Registrar a ${elegidos.size} personas` : 'Registrar asistencia'}
          </button>
        </section>
      </div>
    </div>
  );
}
