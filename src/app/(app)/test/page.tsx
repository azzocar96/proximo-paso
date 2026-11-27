import { Lock } from 'lucide-react';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getActiveEnrollment, getProgress } from '@/lib/course';
import { getSettings, str } from '@/lib/settings';
import { TestRunner, ExternalTest } from './ui';
import { vigilar } from '@/lib/supabase/vigilar';

export const metadata = { title: 'Test de personalidad' };
export default async function TestPage() {
  const { supabase, user } = await requireUser();
  const enrollment = await getActiveEnrollment(supabase, user.id);
  const p = enrollment ? await getProgress(supabase, enrollment.id) : null;

  if (enrollment && !p) return <Locked msg="No pudimos cargar tu progreso en este momento. No es un problema de tu inscripción: intenta de nuevo en un minuto." href="/test" cta="Intentar de nuevo" />;
  if (!p) return <Locked msg="Primero inscríbete al curso; el test se hace después del Paso 3." href="/inicio" cta="Ir al inicio" />;
  if (!p.test_unlocked && !p.test_done)
    return <Locked msg="El test se desbloquea cuando completas el Paso 3." href="/progreso" cta="Ver mi avance" />;

  const s = await getSettings(['assessment_mode', 'assessment_external_url', 'assessment_active_id']);
  const mode = str(s, 'assessment_mode', 'internal_test');
  const activeId = str(s, 'assessment_active_id', '');

  // resultado existente
  const { data: attempt } = await vigilar('app/(app)/test/assessment_attempts', supabase.from('assessment_attempts')
    .select('id, completed_at, assessment_results(total_score, dimension_scores, summary, external_result)')
    .eq('user_id', user.id).eq('enrollment_id', enrollment!.id)
    .not('completed_at', 'is', null).limit(1).maybeSingle());

  if (attempt) {
    const res: any = Array.isArray(attempt.assessment_results)
      ? attempt.assessment_results[0] : attempt.assessment_results;
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold">Test de personalidad</h1>
        <div className="card space-y-3 border-green-200 bg-green-50">
          <p className="font-bold">Test completado</p>
          {res?.dimension_scores && Object.keys(res.dimension_scores).length > 0 && (
            <div>
              <p className="text-sm font-semibold mb-2">Tu resumen por dimensión:</p>
              <ul className="space-y-1 text-sm">
                {Object.entries(res.dimension_scores as Record<string, number>)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, v]) => <li key={k} className="flex justify-between"><span>{k}</span><b>{v}</b></li>)}
              </ul>
            </div>
          )}
          {res?.summary && <p className="text-sm">{res.summary}</p>}
          {res?.external_result && <p className="text-sm"><b>Resultado que reportaste:</b> {res.external_result}</p>}
          <p className="text-xs text-gray-500">Tus resultados son privados: solo tú y el equipo autorizado de la iglesia pueden verlos.</p>
          <Link href="/dream-team" className="btn-primary w-full">Continuar con Dream Team</Link>
        </div>
      </div>
    );
  }

  if (mode === 'external_url') {
    const url = str(s, 'assessment_external_url', '');
    if (!url || !activeId) return <Locked msg="La iglesia todavía no terminó de configurar el test. Escríbenos desde Mensajes y te avisamos cuando esté listo." href="/mensajes" cta="Escribir a la iglesia" />;
    return <ExternalTest url={url} assessmentId={activeId} />;
  }

  if (!activeId) return <Locked msg="La iglesia aún no configuró el test. Vuelve más tarde." href="/inicio" cta="Volver" />;
  const { data: assessment } = await vigilar('app/(app)/test/assessments', supabase.from('assessments')
    .select('id,title,description,is_demo, assessment_sections(id,title,position, assessment_questions(id,question_type,text,required,position,scale_min,scale_max, assessment_options(id,text,position)))')
    .eq('id', activeId).eq('is_active', true).maybeSingle());
  if (!assessment) return <Locked msg="La iglesia aún no configuró el test. Vuelve más tarde." href="/inicio" cta="Volver" />;
  const totalPreguntas = ((assessment as any).assessment_sections ?? []).reduce((n: number, sec: any) => n + (sec.assessment_questions ?? []).length, 0);
  if (totalPreguntas === 0) return <Locked msg="El test todavía no tiene preguntas. Escríbenos desde Mensajes y te avisamos cuando esté listo." href="/mensajes" cta="Escribir a la iglesia" />;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">{assessment.title}</h1>
      {assessment.is_demo && (
        <p className="text-xs font-bold text-amber-700 bg-amber-50 rounded-xl p-3">
          Este test es una versión de muestra mientras la iglesia carga el definitivo.
        </p>
      )}
      {assessment.description && <p className="text-gray-600 text-sm">{assessment.description}</p>}
      <TestRunner assessment={assessment as any} />
    </div>
  );
}

function Locked({ msg, href, cta }: { msg: string; href: string; cta: string }) {
  return (
    <div className="card text-center space-y-3">
      <span className="mx-auto flex items-center justify-center w-14 h-14 rounded-2xl bg-gray-100 text-gray-500"><Lock className="w-6 h-6" aria-hidden /></span>
      <p>{msg}</p>
      <Link href={href} className="btn-primary">{cta}</Link>
    </div>
  );
}
