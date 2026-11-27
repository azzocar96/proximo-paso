import Link from 'next/link';
import { todayInChurch } from '@/lib/tz';
import { CheckCircle2, Clock, CircleDot, Lock, MapPin, GraduationCap } from 'lucide-react';
import { WithdrawButton } from '@/app/(app)/curso/ui';
import { requireUser } from '@/lib/auth';
import { getActiveEnrollment, getProgress, progressPercent } from '@/lib/course';
import { fmtDate, fmtTime } from '@/lib/utils';
import { RequestAttendance } from './request-attendance';

export const metadata = { title: 'Mi avance' };
export default async function ProgresoPage() {
  const { supabase, user } = await requireUser();
  const enrollment = await getActiveEnrollment(supabase, user.id);
  if (!enrollment) {
    return <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">Mi avance</h1>
      <div className="card text-center space-y-3">
        <p className="font-semibold">Todavía no te inscribiste al curso</p>
        <p className="text-sm text-gray-600">Cuando te inscribas, aquí verás tus cuatro pasos y lo que te falta.</p>
        <Link href="/inicio" className="btn-primary w-full">Ir a inscribirme</Link>
      </div>
    </div>;
  }
  const p = await getProgress(supabase, enrollment.id);
  if (!p) return <div className="card text-center space-y-3"><p>No pudimos cargar tu avance en este momento. No es un problema de tu inscripción.</p><Link href="/progreso" className="btn-primary">Intentar de nuevo</Link></div>;
  const ciclo = (enrollment as any).course_cycles as { name?: string; location_name?: string; full_address?: string; certificate_delivery_date?: string } | null;

  const items: { label: string; sub?: string; state: 'done' | 'pending' | 'review' | 'locked'; href?: string; requestSessionId?: string }[] = [];
  const hoy = todayInChurch(); // una clase "ya pasó" cuando su día terminó EN LA IGLESIA
  for (const s of p.steps.filter((x) => x.step <= 3 && !x.is_certification)) {
    const past = s.date ? s.date < hoy : false;
    const requestable = s.unlocked && !s.attended && !s.pending && past;
    items.push({
      label: s.name, sub: s.date ? `${fmtDate(s.date)}${s.start_time ? ' · ' + fmtTime(s.start_time) : ''}` : 'Fecha por confirmar',
      state: s.attended ? 'done' : s.pending ? 'review' : s.unlocked ? 'pending' : 'locked',
      requestSessionId: requestable ? s.session_id : undefined,
    });
  }
  items.push({ label: 'Test de personalidad', state: p.test_done ? 'done' : p.test_unlocked ? 'pending' : 'locked', href: '/test' });
  items.push({ label: 'Formulario Dream Team', state: p.dream_team_done ? 'done' : p.dream_team_unlocked ? 'pending' : 'locked', href: '/dream-team' });
  const s4 = p.steps.find((x) => x.step === 4);
  if (s4) {
    const past4 = s4.date ? s4.date < hoy : false;
    const requestable4 = s4.unlocked && !s4.attended && !s4.pending && past4;
    items.push({
      label: s4.name, sub: s4.date ? fmtDate(s4.date) : 'Fecha por confirmar',
      state: s4.attended ? 'done' : s4.pending ? 'review' : s4.unlocked ? 'pending' : 'locked',
      requestSessionId: requestable4 ? s4.session_id : undefined,
    });
  }
  items.push({ label: 'Certificado', state: p.status === 'certified' ? 'done' : p.eligible_for_certificate ? 'pending' : 'locked', href: '/certificado' });
  // Sesión de certificación (5º domingo, si el ciclo la tiene): entrega presencial
  const certSession = p.steps.find((x) => x.is_certification);
  if (certSession) {
    items.push({
      label: certSession.name,
      sub: certSession.date ? `${fmtDate(certSession.date)}${certSession.start_time ? ' · ' + fmtTime(certSession.start_time) : ''}` : 'Fecha por confirmar',
      state: certSession.attended ? 'done' : certSession.unlocked ? 'pending' : 'locked',
    });
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">Mi avance</h1>
      <div className="card space-y-2">
        {ciclo?.name && <p className="font-bold">{ciclo.name}</p>}
        {ciclo?.location_name && <p className="text-sm text-gray-600 flex items-start gap-1.5"><MapPin className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" aria-hidden /> <span>{ciclo.location_name}{ciclo.full_address ? ` — ${ciclo.full_address}` : ''}</span></p>}
        {ciclo?.certificate_delivery_date && <p className="text-sm text-gray-600 flex items-center gap-1.5"><GraduationCap className="w-4 h-4 text-brand-600 shrink-0" aria-hidden /> Entrega de certificados: {fmtDate(ciclo.certificate_delivery_date)}</p>}
        <div className="flex justify-between text-sm mb-1 pt-1">
          <span>Llevas</span><span className="font-bold">{progressPercent(p)}%</span>
        </div>
        <div className="h-3 rounded-full bg-gray-100 overflow-hidden">
          <div className="h-full bg-brand-600 rounded-full" style={{ width: `${progressPercent(p)}%` }} />
        </div>
      </div>
      <ol className="space-y-3">
        {items.map((it, i) => (
          <li key={i} className="space-y-1">
            <ItemCard {...it} />
            {it.requestSessionId && <RequestAttendance sessionId={it.requestSessionId} label={it.label} />}
          </li>
        ))}
      </ol>
      {['enrolled', 'registered'].includes(enrollment.status) && (
        <div className="pt-2 text-center"><WithdrawButton enrollmentId={enrollment.id} /></div>
      )}
    </div>
  );
}

function ItemCard({ label, sub, state, href }: { label: string; sub?: string; state: 'done' | 'pending' | 'review' | 'locked'; href?: string }) {
  const icon = state === 'done' ? <CheckCircle2 className="w-6 h-6 text-green-600" aria-hidden />
    : state === 'review' ? <Clock className="w-6 h-6 text-blue-600" aria-hidden />
    : state === 'pending' ? <CircleDot className="w-6 h-6 text-amber-500" aria-hidden />
    : <Lock className="w-5 h-5 text-gray-400" aria-hidden />;
  const cls = state === 'done' ? 'border-green-200/70 bg-green-50/50'
    : state === 'review' ? 'border-blue-200/70 bg-blue-50/50'
    : state === 'pending' ? 'border-amber-200/70 bg-amber-50/50' : 'bg-gray-50 opacity-70';
  const label2 = state === 'done' ? 'Hecho' : state === 'review' ? 'En revisión' : state === 'pending' ? 'Te toca' : 'Todavía no';
  const inner = (
    <div className={`card flex items-center gap-4 ${cls}`}>
      {icon}
      <div className="flex-1">
        <p className="font-semibold">{label}</p>
        {sub && <p className="text-sm text-gray-600">{sub}</p>}
      </div>
      <span className="text-xs font-semibold text-gray-500">{label2}</span>
    </div>
  );
  return href && state !== 'locked' ? <Link href={href}>{inner}</Link> : inner;
}
