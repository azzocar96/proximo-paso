import Link from 'next/link';
import { todayInChurch } from '@/lib/tz';
import { ScanLine, CalendarDays, MapPin, BookOpen, Megaphone, CheckCircle2, CircleDot, Lock, ArrowRight, HeartHandshake } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { getActiveEnrollment, getProgress, progressPercent, nextActivity } from '@/lib/course';
import { fmtDate, fmtTime, ENROLLMENT_LABEL } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EnrollButton } from '@/app/(app)/curso/ui';
import { InstalarApp } from '@/components/shell/InstalarApp';
import { Recorrido } from '@/components/ui/Recorrido';
import { ActivarAvisos } from '@/components/push/ActivarAvisos';
import { getSettings } from '@/lib/settings';
import { validTz } from '@/lib/tz';
import { bloqueFecha, hora, type Evento } from '@/lib/eventos';
import { haceCuanto } from '@/lib/utils';

export const metadata = { title: 'Inicio' };
export default async function InicioPage(props: { searchParams?: Promise<{ comunidad?: string }> }) {
  const searchParams = await props.searchParams;
  const { supabase, user } = await requireUser();
  // Todo lo que no depende de lo demás sale a la vez: antes eran cinco viajes
  // seguidos a la base por cada apertura de la pantalla más usada de la app.
  const [profileRes, ministryRes, pendingRes, annRes, enrollment, navRes, pushRes, ajustes] = await Promise.all([
    supabase.from('profiles').select('first_name,active_member').eq('id', user.id).single(),
    // Invitación (no obligación) a servir: solo para el miembro activo que todavía
    // no está en ningún equipo y no tiene una solicitud en curso. Servir es opcional.
    supabase.from('ministry_assignments').select('id').eq('user_id', user.id).in('status', ['assigned', 'active']),
    supabase.from('member_requests').select('id').eq('user_id', user.id).eq('status', 'pending'),
    supabase.from('announcements').select('id,title,content,publish_at')
      .order('priority', { ascending: false }).order('publish_at', { ascending: false }).limit(1).maybeSingle(),
    getActiveEnrollment(supabase, user.id),
    supabase.rpc('fn_my_nav'),
    supabase.rpc('get_push_config'),
    getSettings(['church_timezone']),
  ]);
  const tz = validTz(ajustes.church_timezone);
  const comunidad = navRes.data?.can_community === true;
  const pushKey = pushRes.data?.enabled ? ((pushRes.data?.public_key as string | null) ?? null) : null;
  // Quien ya es parte de la comunidad ve primero lo que pasa en la iglesia.
  const [evRes, postsRes] = comunidad
    ? await Promise.all([supabase.rpc('list_events', { p_past: false, p_limit: 3 }), supabase.rpc('get_latest_general_posts', { p_limit: 2 })])
    : [{ data: null, error: null }, { data: null, error: null }];
  if (evRes.error) console.error('[inicio/list_events]', evRes.error.message);
  if (postsRes.error) console.error('[inicio/get_latest_general_posts]', postsRes.error.message);
  const proximos = (evRes.data as Evento[] | null) ?? [];
  const ultimos = (postsRes.data as { id: string; content: string; created_at: string; image_count: number; author_name: string }[] | null) ?? [];
  for (const [nombre, r] of [['profiles', profileRes], ['ministry_assignments', ministryRes], ['member_requests', pendingRes], ['announcements', annRes]] as const) {
    if (r.error) console.error(`[inicio/${nombre}]`, r.error.message);
  }
  const profile = profileRes.data;
  const ann = annRes.data;
  const invitarAServir = Boolean(profile?.active_member)
    && (ministryRes.data ?? []).length === 0 && (pendingRes.data ?? []).length === 0;
  // Lo que sí depende de la inscripción va después, y solo la rama que toque.
  const progress = enrollment ? await getProgress(supabase, enrollment.id) : null;
  // Sin inscripción: traer el ciclo abierto para que se inscriba AQUÍ, sin
  // buscarlo. Es el punto donde más gente se queda a medias: crea la cuenta y
  // cree que ya está inscrita.
  let ciclosAbiertos: { id: string; name: string; location_name: string | null; primera: string | null }[] = [];
  // Decisión de Jesús (28-nov-2026): quien se retiró vuelve al curso solo si
  // un administrador lo inscribe; no se le ofrece el botón de inscribirse.
  let seRetiro = false;
  if (!enrollment) {
    const { count } = await supabase.from('enrollments').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).eq('status', 'withdrawn');
    seRetiro = (count ?? 0) > 0;
  }
  if (!enrollment && !seRetiro) {
    const { data: abiertos, error } = await supabase.from('course_cycles')
      .select('id,name,location_name,registration_end,course_sessions(session_date,step_number)')
      .eq('status', 'registration_open').is('deleted_at', null).order('registration_start');
    if (error) console.error('[inicio/course_cycles]', error.message);
    const hoy = todayInChurch();
    ciclosAbiertos = (abiertos ?? [])
      .filter((c: any) => !c.registration_end || c.registration_end > new Date().toISOString())
      .map((c: any) => {
        const fechas = (c.course_sessions ?? []).map((x: any) => x.session_date).filter(Boolean).sort();
        return { id: c.id, name: c.name, location_name: c.location_name, primera: fechas[0] ?? null };
      })
      // Un ciclo cuya primera clase ya pasó no se ofrece: la base lo rechazaría igual.
      .filter((c) => !c.primera || c.primera >= hoy);
  }

  const nextSession = progress?.steps.find((s) => !s.attended && s.date);
  const today = todayInChurch();
  const sessionToday = progress?.steps.find((s) => s.date === today && s.status === 'open');
  // Lo que antes vivía en la pantalla "Próxima clase": cuál es, cuándo, dónde y qué falta.
  const sig = progress?.steps.find((s) => !s.attended) ?? null;
  const sigEsHoy = !!sig?.date && sig.date === today;
  const sigYaPaso = !!sig?.date && sig.date < today;
  const faltaRequisito = !!sig && !!progress && sig.step === 4 && progress.steps_done >= 3 && (!progress.test_done || !progress.dream_team_done);
  const lugar = (enrollment as any)?.course_cycles?.location_name as string | undefined;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">Hola, {profile?.first_name || 'bienvenido'}</h1>
      </div>
      {searchParams?.comunidad === '0' && !comunidad && (
        <p role="status" className="rounded-xl bg-gray-100 px-4 py-3 text-sm text-gray-700">
          La Comunidad (muro, eventos y líderes) se abre cuando terminas el curso. ¡Ya falta menos!
        </p>
      )}

      {/* Lo de HOY va primero: es lo único urgente de esta pantalla. */}
      {sessionToday && (
        <Link href="/escanear" className="card flex items-center justify-between gap-4 !border-transparent bg-brand-700 text-white hover:bg-[rgb(186_52_3)] transition-colors">
          <div>
            <p className="font-bold text-lg">¡Hoy es {sessionToday.name}!</p>
            <p className="text-white/90 text-sm">Toca aquí para marcar tu asistencia.</p>
          </div>
          <ScanLine className="w-9 h-9 shrink-0" aria-hidden />
        </Link>
      )}

      <InstalarApp />
      <ActivarAvisos publicKey={pushKey} />

      {comunidad && (
        <section className="space-y-3" aria-labelledby="t-proximos">
          <div className="flex items-baseline justify-between">
            <h2 id="t-proximos" className="font-bold">Próximos eventos</h2>
            <Link href="/eventos" className="py-2 text-sm font-medium text-brand-700">Ver todos</Link>
          </div>
          {proximos.length === 0 ? (
            <p className="text-sm text-gray-500">No hay eventos en agenda. Te avisamos cuando haya uno.</p>
          ) : (
            <ul className="divide-y divide-gray-100 border-y border-gray-100">
              {proximos.map((e) => {
                const f = bloqueFecha(e.starts_at, tz);
                return (
                  <li key={e.id}>
                    <Link href={`/eventos/${e.id}`} className="flex items-center gap-3 py-3">
                      <span className="w-11 shrink-0 text-center leading-none">
                        <span className="block text-xs font-bold text-brand-700">{f.mes}</span>
                        <span className="block text-xl font-extrabold">{f.dia}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block font-semibold truncate ${e.cancelled ? 'line-through text-gray-500' : ''}`}>{e.title}</span>
                        <span className="block text-sm text-gray-600">{e.cancelled ? 'Cancelado' : hora(e.starts_at, tz)}{e.i_am_going && !e.cancelled ? ' · Vas' : ''}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {ultimos.length > 0 && (
            <>
              <div className="flex items-baseline justify-between pt-2">
                <h2 className="font-bold">Lo último del muro</h2>
                <Link href="/muro" className="py-2 text-sm font-medium text-brand-700">Abrir el muro</Link>
              </div>
              <ul className="space-y-3">
                {ultimos.map((p) => (
                  <li key={p.id}>
                    <Link href="/muro" className="block">
                      <p className="text-sm text-gray-500">{p.author_name} · {haceCuanto(p.created_at)}</p>
                      <p className="text-sm line-clamp-2">{p.content || (p.image_count > 0 ? `Compartió ${p.image_count === 1 ? 'una foto' : `${p.image_count} fotos`}.` : '')}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {invitarAServir && (
        <section className="card space-y-2 border-brand-200/60 bg-brand-50/40">
          <p className="font-semibold inline-flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-brand-700" aria-hidden /> Ya eres parte de la comunidad
          </p>
          <p className="text-sm text-gray-600">
            Si en algún momento quieres servir en un ministerio, puedes postularte cuando gustes. No
            hace falta pertenecer a un equipo para seguir aquí: el muro y la vida de la iglesia son
            tuyos igual.
          </p>
          <Link href="/ministerios" className="text-sm font-semibold text-brand-700 inline-flex items-center gap-1">
            Ver los ministerios <ArrowRight className="w-3.5 h-3.5" aria-hidden />
          </Link>
        </section>
      )}

      {enrollment && !progress ? (
        <section className="card space-y-3">
          <h2 className="font-bold">{enrollment.course_cycles?.name}</h2>
          <p className="text-sm text-gray-600">No pudimos cargar tu progreso en este momento. No es un problema de tu inscripción: intenta de nuevo en un minuto.</p>
          <Link href="/inicio" className="btn-secondary text-sm !py-2">Intentar de nuevo</Link>
        </section>
      ) : enrollment && progress ? (
        <section className="card space-y-4">
          {progress.status === 'certified' ? (
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-green-700">Curso completado</p>
              <h2 className="font-bold text-lg">Ya tienes tu certificado</h2>
            </div>
          ) : sig ? (
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wide text-brand-700">{sigEsHoy ? 'Hoy' : sigYaPaso ? 'Te falta confirmar' : 'Tu próxima clase'}</p>
              <h2 className="font-bold text-lg leading-snug">{sig.name}</h2>
              <p className="text-sm text-gray-700 flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-brand-700 shrink-0" aria-hidden />
                {sig.date ? `${fmtDate(sig.date)}${sig.start_time ? ` · ${fmtTime(sig.start_time)}` : ''}` : 'Fecha por confirmar'}
              </p>
              {lugar && <p className="text-sm text-gray-700 flex items-center gap-1.5"><MapPin className="w-4 h-4 text-brand-700 shrink-0" aria-hidden /> {lugar}</p>}
            </div>
          ) : (
            <div>
              <h2 className="font-bold text-lg">Completaste las cuatro clases</h2>
              <p className="text-sm text-gray-600">{nextActivity(progress)}.</p>
            </div>
          )}

          <Recorrido progress={progress} />

          {progress.status === 'certified' && <Link href="/certificado" className="btn-primary w-full">Ver mi certificado</Link>}
          {progress.status !== 'certified' && sig && !sig.unlocked && faltaRequisito && (
            <>
              <p className="text-sm text-amber-800 bg-amber-50 rounded-xl p-3">Antes de esta clase te falta el test y el formulario Dream Team.</p>
              {!progress.test_done
                ? <Link href="/test" className="btn-primary w-full">Hacer el test</Link>
                : <Link href="/dream-team" className="btn-primary w-full">Llenar el Dream Team</Link>}
            </>
          )}
          {progress.status !== 'certified' && sig && !sig.unlocked && !faltaRequisito && (
            <p className="text-sm text-amber-800 bg-amber-50 rounded-xl p-3">Las clases van en orden: primero tiene que estar confirmado el paso anterior. Míralo en tu avance.</p>
          )}
          {progress.status !== 'certified' && sig && sig.unlocked && sigYaPaso && (
            <>
              <p className="text-sm text-amber-800 bg-amber-50 rounded-xl p-3">Esta clase ya pasó y no quedó tu asistencia. Si fuiste, pide que te la confirmen.</p>
              <Link href="/progreso" className="btn-primary w-full">Fui a esta clase</Link>
            </>
          )}
          {progress.status !== 'certified' && sig && sig.unlocked && sigEsHoy && !sessionToday && (
            <Link href="/escanear" className="btn-primary w-full">Marcar mi asistencia</Link>
          )}
          {progress.status !== 'certified' && sig && sig.unlocked && !sigEsHoy && !sigYaPaso && sig.date && (
            <p className="text-sm text-gray-600">Ese día abre la app y toca <b>Asistir</b> para escanear el código del salón.</p>
          )}
          <Link href="/progreso" className="btn-secondary w-full">Ver mi avance</Link>
        </section>
      ) : seRetiro ? (
        <section className="card space-y-3 py-6">
          <h2 className="font-bold text-lg leading-snug">Te retiraste del curso</h2>
          <p className="text-gray-600 text-sm">
            Para volver, en el mismo ciclo o en el próximo, escríbele a quien administra el curso: ellos te inscriben.
          </p>
          <Link href="/mensajes" className="btn-primary w-full">Escribir a la iglesia</Link>
        </section>
      ) : (
        <section className="card space-y-4 py-6 border-brand-200/70">
          <div className="flex items-start gap-3">
            <span className="flex items-center justify-center w-12 h-12 rounded-2xl bg-brand-50 text-brand-700 shrink-0">
              <BookOpen className="w-6 h-6" aria-hidden />
            </span>
            <div>
              <h2 className="font-bold text-lg leading-snug">Te falta un paso: inscribirte al curso</h2>
              <p className="text-gray-600 text-sm mt-1">
                Tu cuenta ya está creada, pero todavía no te inscribiste al curso. Sin eso, el domingo
                no podrás marcar tu asistencia.
              </p>
            </div>
          </div>

          {ciclosAbiertos.length > 0 ? (
            <div className="space-y-3">
              {ciclosAbiertos.map((c) => (
                <div key={c.id} className="rounded-xl border border-gray-200 p-3 space-y-2">
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-sm text-gray-600">
                    {c.primera ? <>Primera clase: <b>{fmtDate(c.primera)}</b></> : 'Fechas por confirmar'}
                    {c.location_name ? <> · {c.location_name}</> : null}
                  </p>
                  <EnrollButton cycleId={c.id} />
                </div>
              ))}
              <p className="text-xs text-gray-500">
                Es un solo toque. Si te arrepientes, puedes retirarte desde <Link href="/progreso" className="underline">Mi avance</Link>.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-gray-50 p-3 text-sm text-gray-700">
              Ahora mismo no hay un curso con inscripciones abiertas. Cuando abra el próximo, aparecerá
              aquí para que te inscribas con un toque.
              <Link href="/mensajes" className="btn-secondary w-full mt-3">Escribir a la iglesia</Link>
            </div>
          )}
        </section>
      )}

      {progress && (progress.test_unlocked || progress.dream_team_unlocked || progress.test_done || progress.dream_team_done) && (
        <section className="grid grid-cols-2 gap-3">
          <Requisito done={progress.test_done} unlocked={progress.test_unlocked} href="/test" label="Test de personalidad" />
          <Requisito done={progress.dream_team_done} unlocked={progress.dream_team_unlocked} href="/dream-team" label="Dream Team" />
        </section>
      )}

      {ann && (
        <section className="card flex gap-3">
          <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-accent/10 text-amber-600 shrink-0">
            <Megaphone className="w-[18px] h-[18px]" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-amber-600 uppercase tracking-widest mb-0.5">Último anuncio</p>
            <h3 className="font-bold">{ann.title}</h3>
            <p className="text-sm text-gray-600 line-clamp-2">{ann.content}</p>
            <Link href="/notificaciones#anuncios" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-700 mt-1">
              Ver todos <ArrowRight className="w-3.5 h-3.5" aria-hidden />
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

function Requisito({ done, unlocked, href, label }: { done: boolean; unlocked: boolean; href: string; label: string }) {
  const icon = done ? <CheckCircle2 className="w-4 h-4 text-green-600" aria-hidden />
    : unlocked ? <CircleDot className="w-4 h-4 text-amber-500" aria-hidden />
    : <Lock className="w-3.5 h-3.5 text-gray-500" aria-hidden />;
  const state = done ? 'Completado' : unlocked ? 'Pendiente' : 'Bloqueado';
  const cls = done ? 'border-green-200/70 bg-green-50/50' : unlocked ? 'border-amber-200/70 bg-amber-50/50' : 'border-gray-200 bg-gray-50 opacity-70';
  return (
    <Link href={unlocked || done ? href : '#'} aria-disabled={!unlocked && !done}
      className={`card !p-4 card-hover ${cls} ${!unlocked && !done ? 'pointer-events-none' : ''}`}>
      <p className="font-semibold text-sm">{label}</p>
      <p className="text-xs mt-1.5 inline-flex items-center gap-1.5 text-gray-600">{icon} {state}</p>
    </Link>
  );
}
