'use client';
import { Check } from 'lucide-react';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { saveDreamTeam } from '@/lib/actions/dreamteam';
import { Alert } from '@/components/ui/Alert';
import { EDUCATION_LEVEL_LABEL, CHURCH_ATTENDANCE_LABEL } from '@/lib/utils';

const AREAS = ['Alabanza', 'Bienvenida', 'Niños', 'Jóvenes', 'Multimedia', 'Intercesión', 'Logística', 'Limpieza', 'Seguridad', 'Consejería'];
const DAYS = ['Domingo AM', 'Domingo PM', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const TIMES = ['Mañana', 'Tarde', 'Noche'];
const MAX_MINISTRY_PREFS = 3;

export function DreamTeamForm({ ministries, questions, initial }: {
  ministries: { id: string; name: string }[];
  questions: { id: string; question_type: string; text: string; options: string[] | null; required: boolean }[];
  initial: any;
}) {
  const extraInit: Record<string, any> = {};
  for (const a of initial?.dream_team_answers ?? []) extraInit[a.question_id] = a.value;
  const [f, setF] = useState({
    interest_areas: (initial?.interest_areas ?? []) as string[],
    talents_text: ((initial?.talents ?? []) as string[]).join(', '),
    experience: initial?.experience ?? '',
    weekly_availability: (initial?.weekly_availability ?? []) as string[],
    available_times: (initial?.available_times ?? []) as string[],
    ministry_interest_ids: (initial?.ministry_interest_ids ?? []) as string[],
    previous_church_experience: initial?.previous_church_experience ?? '',
    comments: initial?.comments ?? '',
    contact_consent: initial?.contact_consent ?? false,
    extra: extraInit,
    education_level: initial?.education_level ?? '',
    education_degree: initial?.education_degree ?? '',
    occupation: initial?.occupation ?? '',
    church_attendance_time: initial?.church_attendance_time ?? '',
    theological_studies: initial?.theological_studies ?? false,
    theological_studies_degree: initial?.theological_studies_degree ?? '',
    guidance_interest: initial?.guidance_interest ?? '',
  });
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const toggle = (key: 'interest_areas' | 'weekly_availability' | 'available_times', v: string) =>
    setF((p) => ({ ...p, [key]: p[key].includes(v) ? p[key].filter((x: string) => x !== v) : [...p[key], v] }));

  function toggleMinistry(id: string) {
    setF((p) => ({
      ...p,
      ministry_interest_ids: p.ministry_interest_ids.includes(id)
        ? p.ministry_interest_ids.filter((x: string) => x !== id)
        : p.ministry_interest_ids.length >= MAX_MINISTRY_PREFS
          ? p.ministry_interest_ids
          : [...p.ministry_interest_ids, id],
    }));
  }

  function payload() {
    return {
      interest_areas: f.interest_areas,
      talents: f.talents_text.split(',').map((s) => s.trim()).filter(Boolean),
      experience: f.experience,
      weekly_availability: f.weekly_availability,
      available_times: f.available_times,
      ministry_interest_ids: f.ministry_interest_ids,
      previous_church_experience: f.previous_church_experience,
      comments: f.comments,
      contact_consent: f.contact_consent,
      extra: f.extra,
      education_level: f.education_level,
      education_degree: f.education_degree,
      occupation: f.occupation,
      church_attendance_time: f.church_attendance_time,
      theological_studies: f.theological_studies,
      theological_studies_degree: f.theological_studies_degree,
      guidance_interest: f.guidance_interest,
    };
  }
  const submit = (complete: boolean) => start(async () => {
    const r = await saveDreamTeam(payload(), complete);
    setMsg(r);
    if (complete && r?.success) router.refresh();
  });

  return (
    <div className="space-y-4">
      {/* Lo imprescindible primero: dónde, cuándo y el permiso. Lo demás, plegado y opcional. */}
      <div className="card space-y-2">
        <p className="label">1. Elige hasta 3 ministerios, en orden de preferencia *</p>
        <p className="text-sm text-gray-500">El primero que toques es tu primera opción. Toca de nuevo para quitarlo.</p>
        <div className="flex flex-wrap gap-2">
          {ministries.map((m) => {
            const order = f.ministry_interest_ids.indexOf(m.id);
            const selected = order !== -1;
            const disabled = !selected && f.ministry_interest_ids.length >= MAX_MINISTRY_PREFS;
            return (
              <button key={m.id} type="button" disabled={disabled} onClick={() => toggleMinistry(m.id)}
                className={`rounded-full px-4 py-2.5 text-sm font-medium border-2 flex items-center gap-1.5 ${
                  selected ? 'border-brand-600 bg-brand-50 text-brand-700'
                  : disabled ? 'border-gray-100 text-gray-300 cursor-not-allowed'
                  : 'border-gray-200 text-gray-600 hover:border-brand-600'
                }`}>
                {selected && (
                  <span className="w-5 h-5 rounded-full bg-brand-600 text-white text-xs flex items-center justify-center">{order + 1}</span>
                )}
                {m.name}
              </button>
            );
          })}
          {ministries.length === 0 && <p className="text-sm text-gray-500">La iglesia todavía no cargó los ministerios. Puedes enviar el formulario igual.</p>}
        </div>
      </div>
      <Chips label="2. ¿Qué días puedes? *" options={DAYS} selected={f.weekly_availability} onToggle={(v) => toggle('weekly_availability', v)} />
      <div className="card space-y-2">
        <label className="label" htmlFor="dt_talentos">3. ¿Qué sabes hacer o te gusta hacer? (opcional)</label>
        <input className="input" id="dt_talentos" value={f.talents_text} placeholder="Ej.: canto, cocina, diseño gráfico"
          onChange={(e) => setF((p) => ({ ...p, talents_text: e.target.value }))} />
      </div>

      {questions.map((q) => (
        <div key={q.id} className="card space-y-2">
          <label className="label">{q.text}{q.required && ' *'}</label>
          {q.question_type === 'single_choice' && Array.isArray(q.options) ? (
            <div className="flex flex-wrap gap-2">
              {q.options.map((o) => (
                <Chip key={o} on={f.extra[q.id] === o} onClick={() => setF((p) => ({ ...p, extra: { ...p.extra, [q.id]: o } }))}>{o}</Chip>
              ))}
            </div>
          ) : q.question_type === 'multiple_choice' && Array.isArray(q.options) ? (
            <div className="flex flex-wrap gap-2">
              {q.options.map((o) => {
                const cur: string[] = f.extra[q.id] ?? [];
                return <Chip key={o} on={cur.includes(o)} onClick={() => setF((p) => ({
                  ...p, extra: { ...p.extra, [q.id]: cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o] } }))}>{o}</Chip>;
              })}
            </div>
          ) : (
            <textarea className="input" value={f.extra[q.id] ?? ''}
              onChange={(e) => setF((p) => ({ ...p, extra: { ...p.extra, [q.id]: e.target.value } }))} />
          )}
        </div>
      ))}

      <details className="card">
        <summary className="cursor-pointer font-semibold">Cuéntanos más sobre ti (opcional)</summary>
        <p className="text-sm text-gray-500 mt-1">Ayuda a ubicarte mejor, pero puedes enviar el formulario sin llenarlo.</p>
        <div className="space-y-4 pt-3">
          <div>
            <p className="label">¿A qué hora del día?</p>
            <div className="flex flex-wrap gap-2">
              {TIMES.map((o) => <Chip key={o} on={f.available_times.includes(o)} onClick={() => toggle('available_times', o)}>{o}</Chip>)}
            </div>
          </div>
          <div>
            <p className="label">Otras áreas que te interesan</p>
            <div className="flex flex-wrap gap-2">
              {AREAS.map((o) => <Chip key={o} on={f.interest_areas.includes(o)} onClick={() => toggle('interest_areas', o)}>{o}</Chip>)}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="dt_exp">Experiencia (trabajos, estudios, voluntariado)</label>
            <textarea className="input min-h-20" id="dt_exp" value={f.experience} onChange={(e) => setF((p) => ({ ...p, experience: e.target.value }))} />
          </div>
          <div>
            <label className="label" htmlFor="dt_prev">¿Serviste antes en otra iglesia?</label>
            <textarea className="input min-h-20" id="dt_prev" value={f.previous_church_experience}
              onChange={(e) => setF((p) => ({ ...p, previous_church_experience: e.target.value }))} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="dt_edu">Nivel de educación</label>
              <select className="input" id="dt_edu" value={f.education_level} onChange={(e) => setF((p) => ({ ...p, education_level: e.target.value }))}>
                <option value="">— Elegir —</option>
                {Object.entries(EDUCATION_LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="dt_tit">Título obtenido</label>
              <input className="input" id="dt_tit" value={f.education_degree} onChange={(e) => setF((p) => ({ ...p, education_degree: e.target.value }))} />
            </div>
            <div>
              <label className="label" htmlFor="dt_ocu">Ocupación actual</label>
              <input className="input" id="dt_ocu" value={f.occupation} onChange={(e) => setF((p) => ({ ...p, occupation: e.target.value }))} />
            </div>
            <div>
              <label className="label" htmlFor="dt_tiempo">Tiempo asistiendo a la iglesia</label>
              <select className="input" id="dt_tiempo" value={f.church_attendance_time} onChange={(e) => setF((p) => ({ ...p, church_attendance_time: e.target.value }))}>
                <option value="">— Elegir —</option>
                {Object.entries(CHURCH_ATTENDANCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-3 text-sm cursor-pointer">
            <input type="checkbox" className="w-5 h-5" checked={f.theological_studies}
              onChange={(e) => setF((p) => ({ ...p, theological_studies: e.target.checked }))} />
            <span>Tengo estudios teológicos</span>
          </label>
          {f.theological_studies && (
            <div>
              <label className="label" htmlFor="dt_teo">¿Cuál?</label>
              <input className="input" id="dt_teo" value={f.theological_studies_degree}
                onChange={(e) => setF((p) => ({ ...p, theological_studies_degree: e.target.value }))} />
            </div>
          )}
          <div>
            <label className="label" htmlFor="dt_ori">¿En qué te gustaría recibir orientación o recursos?</label>
            <textarea className="input min-h-20" id="dt_ori" value={f.guidance_interest}
              onChange={(e) => setF((p) => ({ ...p, guidance_interest: e.target.value }))} />
          </div>
          <div>
            <label className="label" htmlFor="dt_com">Algo más que quieras decirnos</label>
            <textarea className="input min-h-20" id="dt_com" value={f.comments} onChange={(e) => setF((p) => ({ ...p, comments: e.target.value }))} />
          </div>
        </div>
      </details>

      <label className="card flex items-start gap-3 text-sm cursor-pointer">
        <input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0" checked={f.contact_consent}
          onChange={(e) => setF((p) => ({ ...p, contact_consent: e.target.checked }))} />
        <span>Autorizo a la iglesia a contactarme para hablar de dónde puedo servir. *</span>
      </label>
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
      <button className="btn-primary w-full" disabled={pending} onClick={() => submit(true)}>{pending ? 'Enviando…' : 'Enviar'}</button>
      <button className="w-full text-sm text-gray-600 underline py-2" disabled={pending} onClick={() => submit(false)}>Guardar y seguir después</button>
    </div>
  );
}

function Chips({ label, options, selected, onToggle }: { label: string; options: string[]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <div className="card space-y-2">
      <p className="label">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => <Chip key={o} on={selected.includes(o)} onClick={() => onToggle(o)}>{o}</Chip>)}
      </div>
    </div>
  );
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={`rounded-full px-4 py-2 text-sm font-medium border-2 ${on ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-gray-200 text-gray-600 hover:border-brand-600'}`}>
      <span className="inline-flex items-center gap-1.5">{on && <Check className="w-3.5 h-3.5" aria-hidden />}{children}</span>
    </button>
  );
}
