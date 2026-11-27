import Link from 'next/link';
import { todayInChurch } from '@/lib/tz';
import { Church, CalendarDays, Clock3, MapPin, Lock } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { getActiveEnrollment, getProgress } from '@/lib/course';
import { fmtDate, fmtTime } from '@/lib/utils';
import { vigilar } from '@/lib/supabase/vigilar';

export const metadata = { title: 'Próxima clase' };
export default async function ProximaClasePage() {
  const { supabase, user } = await requireUser();
  const enrollment = await getActiveEnrollment(supabase, user.id);
  const p = enrollment ? await getProgress(supabase, enrollment.id) : null;
  const next = p?.steps.find((s) => !s.attended);
  if (enrollment && !p) {
    return <div className="card text-center space-y-3">
      <p>No pudimos cargar tu progreso en este momento. No es un problema de tu inscripción: intenta de nuevo en un minuto.</p>
      <Link href="/proxima-clase" className="btn-primary">Intentar de nuevo</Link>
    </div>;
  }
  if (!p || !next) {
    return <div className="card text-center space-y-3">
      <p>{p ? '¡Completaste todas las clases!' : 'Inscríbete en un ciclo para ver tu próxima clase.'}</p>
      <Link href={p ? '/certificado' : '/curso'} className="btn-primary">{p ? 'Ver mi certificado' : 'Inscribirme'}</Link>
    </div>;
  }
  const yaPaso = !!next.date && next.date < todayInChurch();
  const faltaRequisito = next.step === 4 && p.steps_done >= 3 && (!p.test_done || !p.dream_team_done);
  const { data: session } = await vigilar('app/(app)/proxima-clase/course_sessions', supabase.from('course_sessions').select('*').eq('id', next.session_id).single());
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">Próxima clase</h1>
      <div className="card space-y-3">
        <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-brand-50 text-brand-600"><Church className="w-7 h-7" aria-hidden /></span>
        <h2 className="text-xl font-bold">{next.name}</h2>
        {session?.description && <p className="text-gray-600">{session.description}</p>}
        <p className="font-semibold inline-flex items-center gap-1.5"><CalendarDays className="w-4 h-4 text-brand-600" aria-hidden /> {next.date ? fmtDate(next.date) : 'Fecha por confirmar'}</p>
        {next.start_time && <p className="inline-flex items-center gap-1.5"><Clock3 className="w-4 h-4 text-brand-600" aria-hidden /> {fmtTime(next.start_time)}{next.end_time ? ` – ${fmtTime(next.end_time)}` : ''}</p>}
        {session?.location_name && <p className="inline-flex items-center gap-1.5"><MapPin className="w-4 h-4 text-brand-600" aria-hidden /> {session.location_name}</p>}
        {!next.unlocked && (
          <p className="text-sm text-amber-700 bg-amber-50 rounded-xl p-3 flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" aria-hidden /> {faltaRequisito
              ? 'Antes de esta clase te falta completar el test y el formulario Dream Team.'
              : 'Las clases van en orden: primero tienes que tener confirmado el paso anterior.'}
          </p>
        )}
        {!next.unlocked && faltaRequisito && !p.test_done && <Link href="/test" className="btn-primary w-full">Hacer el test</Link>}
        {!next.unlocked && faltaRequisito && p.test_done && !p.dream_team_done && <Link href="/dream-team" className="btn-primary w-full">Llenar el Dream Team</Link>}
        {!next.unlocked && !faltaRequisito && <Link href="/progreso" className="btn-secondary w-full">Ver mi progreso</Link>}
        {next.unlocked && yaPaso && (
          <p className="text-sm text-amber-700 bg-amber-50 rounded-xl p-3">Esta clase ya pasó y no quedó tu asistencia. Si asististe, pide que te la confirmen desde tu progreso.</p>
        )}
        {next.unlocked && yaPaso && <Link href="/progreso" className="btn-primary w-full">Ir a mi progreso</Link>}
        {next.unlocked && !yaPaso && next.date === todayInChurch() && <Link href="/escanear" className="btn-primary w-full">Marcar mi asistencia</Link>}
        {next.unlocked && !yaPaso && next.date !== todayInChurch() && <p className="text-sm text-gray-600 bg-gray-50 rounded-xl p-3">Ese día abre la app y toca <b>Asistir</b> para escanear el código del salón.</p>}
      </div>
    </div>
  );
}
