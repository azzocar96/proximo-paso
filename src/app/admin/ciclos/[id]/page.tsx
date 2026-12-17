import { ArrowLeft, CalendarDays, QrCode, AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/auth';
import { CycleForm } from '../form';
import { SessionForm, CoordinatorPicker, CycleStatusControls, ArchiveCycleForm, SuggestDateNote, RescheduleForm, CertificationSessionForm } from './ui';
import { fmtDate, fmtTime, ENROLLMENT_LABEL, CYCLE_LABEL } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Alert } from '@/components/ui/Alert';
import { vigilar } from '@/lib/supabase/vigilar';
import { getSettings } from '@/lib/settings';
import { validTz, todayInChurch } from '@/lib/tz';

export const metadata = { title: 'Ciclo' };

/**
 * La pantalla de un ciclo, ordenada por lo que se hace con ella:
 * arriba su estado y lo que falta; luego las clases (con el QR a un toque),
 * quién las atiende y quién está inscrito. Lo que casi nunca se toca
 * (ubicación, radio, certificación) queda plegado al final.
 */
export default async function CicloDetailPage(
  props: { params: Promise<{ id: string }>; searchParams: Promise<{ nuevo?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const { supabase, role } = await requireStaff();
  // Nota (Fase 3a): "admin" quedó inerte — el nivel más alto ahora es pastor/superadmin.
  const isAdmin = ['pastor', 'superadmin'].includes(role);
  const { data: cycle } = await vigilar('app/admin/ciclos/[id]/course_cycles', supabase.from('course_cycles').select('*').eq('id', params.id).maybeSingle());
  if (!cycle) notFound();
  const [{ data: sessions }, { data: enrollments }, { data: coords }, { data: suggested }, settings, { data: people }] = await Promise.all([
    supabase.from('course_sessions').select('*').eq('cycle_id', params.id).order('step_number'),
    supabase.from('enrollments').select('id,status,created_at, profiles(id,first_name,last_name,email,phone)').eq('cycle_id', params.id).order('created_at'),
    supabase.from('cycle_coordinators').select('id,user_id, profiles(first_name,last_name,email)').eq('cycle_id', params.id),
    supabase.rpc('suggest_certificate_date', { p_cycle: params.id }),
    getSettings(['church_timezone']),
    isAdmin
      ? supabase.from('profiles').select('id,first_name,last_name,email').eq('account_status', 'active').order('first_name').limit(500)
      : Promise.resolve({ data: [] as any[] }),
  ]);
  const tz = validTz(settings.church_timezone);
  const hoy = todayInChurch(tz);
  const lista = sessions ?? [];
  const sinFecha = lista.filter((s) => !s.session_date && s.status !== 'cancelled').length;
  const yaAtienden = new Set((coords ?? []).map((c: any) => c.user_id));
  const candidatos = (people ?? []).filter((p: any) => !yaAtienden.has(p.id))
    .map((p: any) => ({ id: p.id as string, nombre: `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim(), email: (p.email ?? '') as string }));
  const inscritos = (enrollments ?? []).filter((e: any) => !['withdrawn', 'cancelled'].includes(e.status));
  // Los que siguen cursando: mientras haya alguno, el ciclo no se archiva.
  const cursando = inscritos.filter((e: any) => !['completed', 'certified'].includes(e.status)).length;
  const retirados = (enrollments ?? []).filter((e: any) => ['withdrawn', 'cancelled'].includes(e.status));

  return (
    <div className="space-y-6 max-w-3xl">
      <Link href="/admin/ciclos" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800"><ArrowLeft className="w-4 h-4" aria-hidden /> Volver a ciclos</Link>

      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-extrabold">{cycle.name}</h1>
          <StatusBadge status={cycle.status} label={CYCLE_LABEL[cycle.status]} />
        </div>
        {searchParams?.nuevo && <Alert kind="success">Ciclo creado con sus cuatro clases. Solo falta elegir quién las atiende, aquí abajo.</Alert>}
        {isAdmin && <CycleStatusControls cycleId={cycle.id} status={cycle.status} />}
        {cycle.registration_end && ['registration_open', 'draft'].includes(cycle.status) && (
          <p className="text-sm text-gray-600">La gente se puede inscribir hasta el {fmtDate(cycle.registration_end, tz)}.</p>
        )}
        {sinFecha > 0 && (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
            <span>{sinFecha === 1 ? 'Hay una clase sin fecha' : `Hay ${sinFecha} clases sin fecha`}: mientras no la tenga, su QR no se puede abrir. Tócala abajo para ponérsela.</span>
          </p>
        )}
        {isAdmin && cycle.status !== 'archived' && (coords ?? []).length === 0 && (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
            <span>Nadie atiende este ciclo todavía. Un administrador siempre puede abrir el QR, pero conviene elegir a quien va a estar en el salón.</span>
          </p>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="font-bold text-lg">Clases</h2>
        <div className="grid gap-3">
          {lista.map((s) => {
            const esHoy = s.session_date === hoy;
            return (
              <div key={s.id} className={`card space-y-3 ${esHoy ? 'border-brand-200 bg-brand-50/40' : ''}`}>
                <div>
                  {esHoy && <p className="text-xs font-bold uppercase tracking-wide text-brand-700">Hoy</p>}
                  <p className="font-semibold">{s.is_certification ? `Certificación · ${s.name}` : s.name}</p>
                  <p className="text-sm text-gray-600 inline-flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4 text-brand-700 shrink-0" aria-hidden />
                    {s.session_date ? `${fmtDate(s.session_date)}${s.start_time ? ` · ${fmtTime(s.start_time)}` : ''}` : 'Sin fecha todavía'}
                    {s.status === 'cancelled' ? ' · cancelada' : ''}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link href={`/admin/sesiones/${s.id}/qr`} className={`${esHoy ? 'btn-primary' : 'btn-secondary'} !py-2 text-center inline-flex items-center justify-center gap-1.5`}>
                    <QrCode className="w-4 h-4" aria-hidden /> {esHoy ? 'Abrir el QR' : 'QR'}
                  </Link>
                  <Link href={`/admin/asistencia?sesion=${s.id}`} className="btn-secondary !py-2 text-center">Asistencia</Link>
                </div>
                {isAdmin && <details>
                  <summary className="cursor-pointer text-sm text-brand-700 underline py-1">Cambiar fecha u hora</summary>
                  <div className="pt-3">
                    <SessionForm session={s} isAdmin={isAdmin} />
                    {/* key con la fecha: remonta el form tras reprogramar para no mostrar la fecha vieja */}
                    {isAdmin && <RescheduleForm key={`${s.id}-${s.session_date ?? 'sin-fecha'}`} session={s} />}
                  </div>
                </details>}
              </div>
            );
          })}
          {lista.length === 0 && <p className="card text-sm text-gray-600">Este ciclo no tiene clases. Crea uno nuevo desde Ciclos › Nuevo ciclo.</p>}
        </div>
      </section>

      {isAdmin && (
        <section className="space-y-3">
          <h2 className="font-bold text-lg">Quién atiende las clases</h2>
          <div className="card space-y-3">
            <p className="text-sm text-gray-600">Estas personas pueden abrir el QR y registrar asistencia de este ciclo desde su teléfono.</p>
            <CoordinatorPicker cycleId={cycle.id} candidatos={candidatos}
              actuales={(coords ?? []).map((c: any) => ({ id: c.id as string, nombre: `${c.profiles?.first_name ?? ''} ${c.profiles?.last_name ?? ''}`.trim(), email: (c.profiles?.email ?? '') as string }))} />
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-bold text-lg">Inscritos ({inscritos.length})</h2>
        <div className="card">
          <ul className="divide-y divide-gray-100">
            {inscritos.map((e: any) => (
              <li key={e.id} className="py-3 flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-medium truncate">{e.profiles?.first_name} {e.profiles?.last_name}</span>
                  <span className="block text-xs text-gray-500 truncate">{e.profiles?.email}{e.profiles?.phone ? ` · ${e.profiles.phone}` : ''}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <StatusBadge status={e.status} label={ENROLLMENT_LABEL[e.status]} />
                  {isAdmin && <Link className="text-sm text-brand-700 underline py-2" href={`/admin/participantes/${e.profiles?.id}`}>Ver</Link>}
                </span>
              </li>
            ))}
            {inscritos.length === 0 && (
              <li className="py-3 text-sm text-gray-600">
                {cycle.status === 'registration_open' ? 'Todavía nadie se ha inscrito. Comparte el enlace o el afiche de la app para que se registren.' : 'Nadie inscrito.'}
              </li>
            )}
          </ul>
        </div>
        {isAdmin && retirados.length > 0 && (
          <details className="card">
            <summary className="cursor-pointer font-semibold">Se retiraron ({retirados.length})</summary>
            <p className="text-xs text-gray-500 mt-2">No pueden volver solos a este ciclo. Desde su ficha puedes reactivarlos aquí o pasarlos a otro ciclo.</p>
            <ul className="divide-y divide-gray-100 mt-1">
              {retirados.map((e: any) => (
                <li key={e.id} className="py-3 flex items-center justify-between gap-3">
                  <span className="block font-medium truncate min-w-0">{e.profiles?.first_name} {e.profiles?.last_name}</span>
                  <Link className="text-sm text-brand-700 underline py-2 shrink-0" href={`/admin/participantes/${e.profiles?.id}`}>Ver ficha</Link>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {isAdmin && (
        <details className="card">
          <summary className="cursor-pointer font-semibold">Entrega de certificados</summary>
          <div className="pt-3 space-y-3">
            {suggested && <SuggestDateNote suggested={suggested as unknown as string} current={cycle.certificate_delivery_date} />}
            {!lista.some((s) => s.is_certification) && (
              <CertificationSessionForm cycleId={cycle.id}
                suggestedDate={cycle.certificate_delivery_date ?? (suggested as unknown as string) ?? null} />
            )}
            {lista.some((s) => s.is_certification) && <p className="text-sm text-gray-600">Este ciclo ya tiene su clase de certificación, arriba en la lista.</p>}
          </div>
        </details>
      )}

      {isAdmin && (
        <details className="card">
          <summary className="cursor-pointer font-semibold">Más opciones del ciclo</summary>
          <p className="text-xs text-gray-500 mt-1">Nombre, cupos, lugar y ubicación. Normalmente no hace falta tocar nada aquí.</p>
          <div className="pt-3"><CycleForm cycle={cycle} tz={tz} /></div>
        </details>
      )}

      {isAdmin && cycle.status !== 'archived' && (
        <details className="card">
          <summary className="cursor-pointer font-semibold">Archivar este ciclo</summary>
          <div className="pt-3"><ArchiveCycleForm cycleId={cycle.id} nombre={cycle.name} inscritos={cursando} /></div>
        </details>
      )}
    </div>
  );
}
