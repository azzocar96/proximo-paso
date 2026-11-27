'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toggleDreamTeamQuestion, addDreamTeamQuestion, updateDreamTeamQuestion, deleteDreamTeamQuestion } from '@/lib/actions/admin';
import { pedirMotivo } from '@/lib/pedir-motivo';
import { Alert } from '@/components/ui/Alert';

export function DreamTeamAdmin({ questions }: { questions: any[] }) {
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const [nq, setNq] = useState({ text: '', type: 'short_text', options: '', required: false });
  const router = useRouter();
  const run = (fn: () => Promise<any>) => start(async () => { setMsg(await fn()); router.refresh(); });
  return (
    <section className="card space-y-3">
      <h2 className="font-bold">Preguntas adicionales configurables</h2>
      <p className="text-xs text-gray-500">Los campos base (intereses, talentos, disponibilidad, ministerios, consentimiento) siempre están. Aquí agregas o desactivas preguntas extra.</p>
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
      <ul className="divide-y text-sm">
        {questions.map((q) => (
          <li key={q.id} className="py-2 flex justify-between items-center gap-3">
            <span className={q.is_active ? '' : 'text-gray-500 line-through'}>{q.text}{q.required && ' *'}</span>
            <span className="flex flex-wrap justify-end gap-x-3 shrink-0 text-sm">
              <button className="underline text-brand-700 py-1" disabled={pending} onClick={async () => {
                const t = await pedirMotivo('Corregir la pregunta', { inicial: q.text, minimo: 5, boton: 'Guardar', ayuda: 'Cambia solo el texto.' });
                if (t) run(() => updateDreamTeamQuestion(q.id, t, q.required));
              }}>Corregir</button>
              <button className="underline py-1" disabled={pending} onClick={() => run(() => updateDreamTeamQuestion(q.id, q.text, !q.required))}>{q.required ? 'Hacer opcional' : 'Hacer obligatoria'}</button>
              <button className="underline py-1" disabled={pending}
                onClick={() => run(() => toggleDreamTeamQuestion(q.id, !q.is_active))}>
                {q.is_active ? 'Desactivar' : 'Activar'}
              </button>
              <button className="underline text-red-600 py-1" disabled={pending} onClick={() => { if (confirm('¿Borrar esta pregunta?')) run(() => deleteDreamTeamQuestion(q.id)); }}>Borrar</button>
            </span>
          </li>
        ))}
      </ul>
      <div className="grid md:grid-cols-2 gap-2">
        <input className="input" placeholder="Texto de la nueva pregunta" value={nq.text} onChange={(e) => setNq({ ...nq, text: e.target.value })} />
        <select className="input" value={nq.type} onChange={(e) => setNq({ ...nq, type: e.target.value })}>
          <option value="short_text">Texto corto</option>
          <option value="long_text">Texto largo</option>
          <option value="single_choice">Elegir una opción</option>
          <option value="multiple_choice">Elegir varias opciones</option>
        </select>
      </div>
      {(nq.type === 'single_choice' || nq.type === 'multiple_choice') && (
        <input className="input" placeholder="Opciones separadas por coma" value={nq.options} onChange={(e) => setNq({ ...nq, options: e.target.value })} />
      )}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="w-5 h-5" checked={nq.required} onChange={(e) => setNq({ ...nq, required: e.target.checked })} /> Es obligatoria</label>
      <button className="btn-secondary !py-2" disabled={pending || nq.text.trim().length < 5}
        onClick={() => run(async () => { const r = await addDreamTeamQuestion(nq.text, nq.type, nq.options, nq.required); setNq({ text: '', type: nq.type, options: '', required: false }); return r; })}>
        + Agregar pregunta
      </button>
    </section>
  );
}
