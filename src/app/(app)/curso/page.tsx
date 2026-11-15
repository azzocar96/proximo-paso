import { MapPin, GraduationCap, CheckCircle2 } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { fmtDate, CYCLE_LABEL, ENROLLMENT_LABEL } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EnrollButton, WithdrawButton } from './ui';
import { vigilar } from '@/lib/supabase/vigilar';
import { utcToChurchLocal } from '@/lib/tz';

export const metadata = { title: 'Mi curso' };
export default async function CursoPage() {
  const { supabase, user } = await requireUser();
  const { data: myEnrollments } = await vigilar('app/(app)/curso/enrollments', supabase.from('enrollments')
    .select('*, course_cycles(id,name,description,status,location_name,full_address,certificate_delivery_date)')
    .eq('user_id', user.id).order('created_at', { ascending: false }));
  const { data: rawCycles } = await vigilar('app/(app)/curso/course_cycles', supabase.from('course_cycles')
    .select('*, course_sessions(session_date,status)').eq('status', 'registration_open').is('deleted_at', null).order('registration_start'));
  // Solo se ofrece "Inscribirme" donde de verdad se puede: plazo vigente y sin
  // clases ya pasadas (misma regla que aplica la base). Antes se mostraba el
  // botón y la persona chocaba con el error después de tocarlo.
  const hoy = utcToChurchLocal(new Date().toISOString()).slice(0, 10);
  const ahora = new Date().toISOString();
  const openCycles = (rawCycles ?? []).filter((c: any) =>
    (!c.registration_end || new Date(c.registration_end).toISOString() > ahora)
    && !(c.course_sessions ?? []).some((s: any) => s.status !== 'cancelled' && s.session_date && s.session_date < hoy));
  const enrolledIds = new Set((myEnrollments ?? []).filter(e => !['withdrawn','cancelled'].includes(e.status)).map((e) => e.cycle_id));

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">Mi curso</h1>
      {(myEnrollments ?? []).filter(e => !['withdrawn','cancelled'].includes(e.status)).map((e) => (
        <section key={e.id} className="card space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">{e.course_cycles?.name}</h2>
            <StatusBadge status={e.status} label={ENROLLMENT_LABEL[e.status]} />
          </div>
          {e.course_cycles?.description && <p className="text-sm text-gray-600">{e.course_cycles.description}</p>}
          {e.course_cycles?.location_name && (
            <p className="text-sm text-gray-600 inline-flex items-center gap-1.5"><MapPin className="w-4 h-4 text-brand-600 shrink-0" aria-hidden /> {e.course_cycles.location_name} — {e.course_cycles.full_address}</p>
          )}
          {e.course_cycles?.certificate_delivery_date && (
            <p className="text-sm text-gray-600 inline-flex items-center gap-1.5"><GraduationCap className="w-4 h-4 text-brand-600 shrink-0" aria-hidden /> Entrega de certificados: {fmtDate(e.course_cycles.certificate_delivery_date)}</p>
          )}
          {['enrolled','registered'].includes(e.status) && <WithdrawButton enrollmentId={e.id} />}
        </section>
      ))}

      <h2 className="text-lg font-bold">Ciclos con inscripción abierta</h2>
      {(openCycles ?? []).length === 0 && (
        <p className="card text-gray-600 text-sm">Por ahora no hay un ciclo con inscripciones abiertas. Como las clases van en orden, no se puede entrar a un ciclo que ya empezó. Tu cuenta queda lista para el próximo; si tienes dudas, pregunta en la iglesia después del servicio.</p>
      )}
      {(openCycles ?? []).map((c) => (
        <section key={c.id} className="card space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">{c.name}</h3>
            <StatusBadge status={c.status} label={CYCLE_LABEL[c.status]} />
          </div>
          {c.description && <p className="text-sm text-gray-600">{c.description}</p>}
          <p className="text-sm text-gray-600">
            {c.registration_end ? `Inscripciones hasta: ${fmtDate(c.registration_end)}` : ''}
            {c.capacity ? ` · Cupos: ${c.capacity}` : ''}
          </p>
          {enrolledIds.has(c.id)
            ? <p className="text-sm font-semibold text-green-700 inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" aria-hidden /> Ya estás inscrito en este ciclo</p>
            : <EnrollButton cycleId={c.id} />}
        </section>
      ))}
    </div>
  );
}
