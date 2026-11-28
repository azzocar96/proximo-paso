import Link from 'next/link';
import { Users, UserCheck, AlertCircle, Award, GraduationCap, HeartHandshake, ArrowRight, TrendingUp } from 'lucide-react';
import { requireStaff } from '@/lib/auth';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CYCLE_LABEL, fmtTime } from '@/lib/utils';
import { vigilar } from '@/lib/supabase/vigilar';
import { utcToChurchLocal } from '@/lib/tz';
import { getSettings } from '@/lib/settings';

export const metadata = { title: 'Dashboard' };
export default async function AdminDashboard() {
  const { supabase, role } = await requireStaff();
  const esAdmin = ['pastor', 'superadmin'].includes(role);
  const [{ count: enrolled }, { count: activeP }, { count: pendingReq }, { count: eligible }, { count: issued }, { count: pendingMin }, { data: cycles }] = await Promise.all([
    supabase.from('enrollments').select('id', { count: 'exact', head: true }).not('status', 'in', '("withdrawn","cancelled")'),
    supabase.from('enrollments').select('id', { count: 'exact', head: true }).in('status', ['enrolled', 'in_progress', 'requirements_pending']),
    supabase.from('enrollments').select('id', { count: 'exact', head: true }).eq('status', 'requirements_pending'),
    supabase.from('certificates').select('id', { count: 'exact', head: true }).in('status', ['eligible', 'pending_approval']),
    supabase.from('certificates').select('id', { count: 'exact', head: true }).in('status', ['issued', 'physical_pending', 'ready_for_pickup', 'delivered']),
    supabase.from('ministry_assignments').select('id', { count: 'exact', head: true }).in('status', ['suggested', 'interested', 'pending_contact']),
    supabase.from('course_cycles').select('id,name,status').is('deleted_at', null).in('status', ['registration_open', 'active']).order('created_at', { ascending: false }),
  ]);

  // asistencia por paso de ciclos activos
  const cycleIds = (cycles ?? []).map((c) => c.id);
  let byStep: { step: number; count: number }[] = [];
  if (cycleIds.length) {
    const { data: sessions } = await vigilar('app/admin/course_sessions', supabase.from('course_sessions').select('id,step_number,cycle_id').in('cycle_id', cycleIds));
    const sessionMap = new Map((sessions ?? []).map((s) => [s.id, s.step_number]));
    const { data: att } = await vigilar('app/admin/attendance_records', supabase.from('attendance_records').select('session_id').in('session_id', [...sessionMap.keys()]));
    const agg = new Map<number, number>();
    for (const a of att ?? []) {
      const st = sessionMap.get(a.session_id)!;
      agg.set(st, (agg.get(st) ?? 0) + 1);
    }
    byStep = [1, 2, 3, 4].map((s) => ({ step: s, count: agg.get(s) ?? 0 }));
  }
  const maxStep = Math.max(1, ...byStep.map((s) => s.count));

  // La clase de HOY, arriba de todo: abrir el QR desde el teléfono eran unos
  // 5 toques y desplazarse por las tarjetas. La fecha es la de la iglesia.
  const hoy = utcToChurchLocal(new Date().toISOString()).slice(0, 10);
  const { data: deHoy } = cycleIds.length
    ? await vigilar('app/admin/course_sessions_hoy', supabase.from('course_sessions')
        .select('id,step_number,name,start_time,status,is_certification, course_cycles(name)')
        .in('cycle_id', cycleIds).eq('session_date', hoy).neq('status', 'cancelled').order('start_time'))
    : { data: [] as any[] };

  // Guía de primer uso: se muestra solo a quien administra y solo mientras falte algo.
  let pasos: { titulo: string; detalle: string; href: string; hecho: boolean }[] = [];
  if (esAdmin) {
    const [ajustes, { count: atienden }, { data: filaLugar }, { data: borradores }] = await Promise.all([
      getSettings(['class_location', 'certificate_signatures', 'assessment_mode', 'assessment_external_url', 'assessment_active_id']),
      cycleIds.length ? supabase.from('cycle_coordinators').select('id', { count: 'exact', head: true }).in('cycle_id', cycleIds) : Promise.resolve({ count: 0 } as any),
      supabase.from('app_settings').select('updated_by').eq('key', 'class_location').maybeSingle(),
      supabase.from('course_cycles').select('id,name').eq('status', 'draft').is('deleted_at', null).order('created_at', { ascending: false }).limit(1),
    ]);
    const loc = ajustes.class_location as { latitude?: number } | undefined;
    // El lugar viene precargado de fábrica: solo cuenta como hecho cuando una
    // persona lo revisó y lo guardó (updated_by), idealmente parada en el salón.
    const lugarRevisado = typeof loc?.latitude === 'number' && !!filaLugar?.updated_by;
    const firmas = Array.isArray(ajustes.certificate_signatures) ? ajustes.certificate_signatures.length : 0;
    // El test cuenta como listo solo si el que está EN EL CURSO es real, activo y tiene preguntas.
    let testListo = ajustes.assessment_mode === 'external_url' && !!ajustes.assessment_external_url;
    const idTest = typeof ajustes.assessment_active_id === 'string' ? ajustes.assessment_active_id : '';
    if (!testListo && idTest) {
      const { data: t } = await supabase.from('assessments').select('id,is_demo,is_active').eq('id', idTest).is('deleted_at', null).maybeSingle();
      if (t && t.is_active && !t.is_demo) {
        const { data: secs } = await supabase.from('assessment_sections').select('id').eq('assessment_id', idTest);
        const sIds = (secs ?? []).map((s) => s.id);
        const { count } = sIds.length
          ? await supabase.from('assessment_questions').select('id', { count: 'exact', head: true }).in('section_id', sIds)
          : { count: 0 };
        testListo = (count ?? 0) > 0;
      }
    }
    const primerCiclo = cycleIds[0];
    const borrador = (borradores ?? [])[0] as { id: string; name: string } | undefined;
    pasos = [
      { titulo: 'Decirle a la app dónde son las clases', detalle: 'Revisa el lugar y guárdalo, mejor parado en el salón.', href: '/admin/configuracion#lugar', hecho: lugarRevisado },
      cycleIds.length === 0 && borrador
        // Un ciclo guardado sin abrir no se veía aquí y el Panel volvía a mandar a
        // "Nuevo ciclo": así se creaban ciclos repetidos.
        ? { titulo: `Abrir las inscripciones de "${borrador.name}"`, detalle: 'El ciclo ya está creado; falta abrirlo para que la gente se inscriba.', href: `/admin/ciclos/${borrador.id}`, hecho: false }
        : { titulo: 'Crear el ciclo del mes', detalle: 'Las cuatro fechas y la hora.', href: '/admin/ciclos/nuevo', hecho: cycleIds.length > 0 },
      { titulo: 'Elegir quién atiende las clases', detalle: 'Quien abrirá el QR en el salón.', href: primerCiclo ? `/admin/ciclos/${primerCiclo}` : '/admin/ciclos', hecho: (atienden ?? 0) > 0 },
      { titulo: 'Poner las firmas del certificado', detalle: 'Sin firmas, el certificado sale sin firmar.', href: '/admin/configuracion', hecho: firmas > 0 },
      { titulo: 'Cargar el test real', detalle: 'Créalo con sus preguntas y toca "Usar en el curso".', href: '/admin/evaluaciones', hecho: testListo },
    ];
    if (pasos.every((p) => p.hecho)) pasos = [];
  }

  const cards = [
    { label: 'Inscritos', value: enrolled ?? 0, href: '/admin/reportes', Icon: Users },
    { label: 'Cursando ahora', value: activeP ?? 0, href: '/admin/reportes', Icon: UserCheck },
    { label: 'Les falta test o Dream Team', value: pendingReq ?? 0, href: '/admin/reportes', Icon: AlertCircle },
    { label: 'Certificados por aprobar', value: eligible ?? 0, href: '/admin/certificados', Icon: Award },
    { label: 'Certificados emitidos', value: issued ?? 0, href: '/admin/certificados', Icon: GraduationCap },
    { label: 'Esperan respuesta de un ministerio', value: pendingMin ?? 0, href: '/admin/ministerios', Icon: HeartHandshake },
  ];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">Resumen</h1>
        <p className="text-sm text-gray-500">Cómo va el curso hoy.</p>
      </div>
      {pasos.length > 0 && (
        <section className="card border-brand-200 space-y-3">
          <div>
            <p className="font-bold">Para dejar el curso listo</p>
            <p className="text-sm text-gray-600">{pasos.filter((p) => p.hecho).length} de {pasos.length} hechos.</p>
          </div>
          <ol className="space-y-2">
            {pasos.map((p, i) => (
              <li key={p.titulo}>
                {p.hecho
                  ? <p className="flex items-center gap-3 text-sm text-gray-500"><span className="flex items-center justify-center w-7 h-7 rounded-full bg-green-100 text-green-700 font-bold shrink-0">✓</span><span className="line-through">{p.titulo}</span></p>
                  : <Link href={p.href} className="flex items-center gap-3 rounded-xl border border-gray-200 p-3 hover:border-brand-600">
                      <span className="flex items-center justify-center w-7 h-7 rounded-full bg-brand-700 text-white font-bold text-sm shrink-0">{i + 1}</span>
                      <span className="min-w-0"><span className="block font-semibold">{p.titulo}</span><span className="block text-xs text-gray-500">{p.detalle}</span></span>
                      <ArrowRight className="w-4 h-4 text-gray-500 ml-auto shrink-0" aria-hidden />
                    </Link>}
              </li>
            ))}
          </ol>
        </section>
      )}
      {(deHoy ?? []).map((s: any) => (
        <section key={s.id} className="card border-brand-200 bg-brand-50/50 space-y-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-brand-700">Clase de hoy{s.start_time ? ` · ${fmtTime(s.start_time)}` : ''}</p>
            <p className="font-bold text-lg">{s.is_certification ? 'Certificación' : s.name}</p>
            <p className="text-sm text-gray-600">{s.course_cycles?.name}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Link href={`/admin/sesiones/${s.id}/qr`} className="btn-primary text-center">Abrir el QR</Link>
            <Link href={`/admin/asistencia?sesion=${s.id}`} className="btn-secondary text-center">Asistencia a mano</Link>
          </div>
        </section>
      ))}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {cards.map(({ label, value, href, Icon }) => (
          <Link key={label} href={href} className="card card-hover relative overflow-hidden group">
            <div aria-hidden className="absolute -top-6 -right-6 w-20 h-20 rounded-full bg-brand-50 blur-xl opacity-0 group-hover:opacity-100 transition-opacity" />
            <span className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-brand-50 text-brand-700 mb-3">
              <Icon className="w-[18px] h-[18px]" aria-hidden />
            </span>
            <p className="relative text-3xl font-extrabold tracking-tight text-gray-900 tabular-nums">{value}</p>
            <p className="relative text-[13px] text-gray-500">{label}</p>
          </Link>
        ))}
      </div>
      {byStep.length > 0 && (
        <section className="card">
          <h2 className="font-bold mb-4 inline-flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-brand-700" aria-hidden /> Asistencia por paso (ciclos en curso)
          </h2>
          <div className="space-y-3">
            {byStep.map((s) => (
              <div key={s.step} className="flex items-center gap-3">
                <span className="w-14 text-[13px] font-medium text-gray-500 shrink-0">Paso {s.step}</span>
                <div className="flex-1 h-2.5 rounded-full bg-gray-100 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-500 transition-all"
                    style={{ width: `${Math.max(4, Math.round((s.count / maxStep) * 100))}%`, opacity: s.count === 0 ? 0.15 : 1 }} />
                </div>
                <span className="w-8 text-right text-sm font-bold text-gray-900 tabular-nums shrink-0">{s.count}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="card">
        <h2 className="font-bold mb-2">Ciclos en curso</h2>
        {(cycles ?? []).length === 0 && <p className="text-sm text-gray-600">No hay ningún ciclo en curso. {esAdmin ? <Link className="text-brand-700 underline" href="/admin/ciclos/nuevo">Crear uno</Link> : 'Lo crea un administrador.'}</p>}
        <ul className="divide-y divide-gray-100">
          {(cycles ?? []).map((c) => (
            <li key={c.id}>
              <Link href={`/admin/ciclos/${c.id}`} className="py-3 flex justify-between items-center group">
                <span className="inline-flex items-center gap-3">
                  <span className="font-medium text-gray-800">{c.name}</span>
                  <StatusBadge status={c.status} label={CYCLE_LABEL[c.status]} />
                </span>
                <span className="inline-flex items-center gap-1 text-sm font-medium text-gray-500 group-hover:text-brand-700 transition-colors">
                  Gestionar <ArrowRight className="w-4 h-4" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
