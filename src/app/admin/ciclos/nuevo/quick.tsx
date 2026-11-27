'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useFormState, useFormStatus } from 'react-dom';
import { MapPin } from 'lucide-react';
import { createCycleQuick } from '@/lib/actions/admin';
import { Alert } from '@/components/ui/Alert';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function sumar(iso: string, dias: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}
function diaSemana(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn-primary w-full" disabled={pending}>{pending ? 'Creando el ciclo…' : 'Crear el ciclo'}</button>;
}

/**
 * Un ciclo nuevo en una sola pantalla. Se elige el día de la primera clase y
 * la app PROPONE las otras tres (una por semana); quien administra revisa y
 * cambia la que haga falta antes de crear. Nada se calcula a escondidas.
 */
export function QuickCycleForm({ hoy, courseName, stepNames, startTime, endTime, lugar }: {
  hoy: string; courseName: string; stepNames: string[]; startTime: string; endTime: string;
  lugar: { name: string; address: string; radius: number } | null;
}) {
  const [state, action] = useFormState(createCycleQuick, null);
  const [fechas, setFechas] = useState(['', '', '', '']);
  const [tocadas, setTocadas] = useState([false, false, false, false]);
  const [nombre, setNombre] = useState('');
  const [nombreTocado, setNombreTocado] = useState(false);
  const [cierre, setCierre] = useState('');
  const [cierreTocado, setCierreTocado] = useState(false);

  function cambiar(i: number, v: string) {
    const next = [...fechas]; next[i] = v;
    const t = [...tocadas]; t[i] = true;
    if (i === 0 && v) {
      // Propuesta: una clase por semana. Solo rellena las que nadie ha tocado.
      for (let k = 1; k < 4; k++) if (!t[k]) next[k] = sumar(v, 7 * k);
      if (!nombreTocado) { const [y, m] = v.split('-').map(Number); setNombre(`${courseName} · ${MESES[m - 1]} ${y}`); }
      if (!cierreTocado) setCierre(v);
    }
    setFechas(next); setTocadas(t);
  }
  const desorden = fechas.findIndex((d, i) => i > 0 && d && fechas[i - 1] && d <= fechas[i - 1]);

  if (!lugar) {
    return (
      <div className="card space-y-3">
        <p className="font-semibold">Antes del primer ciclo, dile a la app dónde son las clases</p>
        <p className="text-sm text-gray-600">Se hace una sola vez. Con eso la app comprueba que quien marca asistencia está en el salón.</p>
        <Link href="/admin/configuracion#lugar" className="btn-primary w-full text-center block">Configurar el lugar de las clases</Link>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <section className="card space-y-4">
        <div>
          <h2 className="font-bold">1. ¿Qué días son las clases?</h2>
          <p className="text-sm text-gray-600">Elige el día del Paso 1. La app propone los otros tres, uno por semana: revísalos y cambia el que haga falta.</p>
        </div>
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <label className="label" htmlFor={`date_${i + 1}`}>Paso {i + 1}{stepNames[i] ? ` · ${stepNames[i]}` : ''}</label>
            <input className="input" id={`date_${i + 1}`} name={`date_${i + 1}`} type="date" required min={hoy}
              value={fechas[i]} onChange={(e) => cambiar(i, e.target.value)} />
            {fechas[i] && (
              <p className={`text-xs mt-1 ${diaSemana(fechas[i]) === 'domingo' ? 'text-gray-500' : 'text-amber-700'}`}>
                Cae en {diaSemana(fechas[i])}{diaSemana(fechas[i]) === 'domingo' ? '.' : '. Revisa que sea el día correcto.'}
                {i > 0 && !tocadas[i] ? ' (propuesta)' : ''}
              </p>
            )}
          </div>
        ))}
        {desorden > 0 && <Alert kind="error">La fecha del Paso {desorden + 1} tiene que ser posterior a la del Paso {desorden}.</Alert>}
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">2. ¿A qué hora?</h2>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="start_time">Empieza</label>
            <input className="input" id="start_time" name="start_time" type="time" required defaultValue={startTime} /></div>
          <div><label className="label" htmlFor="end_time">Termina</label>
            <input className="input" id="end_time" name="end_time" type="time" defaultValue={endTime} /></div>
        </div>
        <p className="text-sm text-gray-600 inline-flex items-start gap-1.5">
          <MapPin className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" aria-hidden />
          <span>{lugar.name || 'Lugar de las clases'}{lugar.address ? ` — ${lugar.address}` : ''}. <Link href="/admin/configuracion#lugar" className="text-brand-600 underline">Cambiar el lugar</Link></span>
        </p>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">3. Inscripciones</h2>
        <div><label className="label" htmlFor="name">Nombre del ciclo</label>
          <input className="input" id="name" name="name" required value={nombre}
            onChange={(e) => { setNombre(e.target.value); setNombreTocado(true); }} placeholder={`${courseName} · mes y año`} /></div>
        <div><label className="label" htmlFor="registration_end">La gente se puede inscribir hasta el</label>
          <input className="input" id="registration_end" name="registration_end" type="date" required min={hoy}
            value={cierre} onChange={(e) => { setCierre(e.target.value); setCierreTocado(true); }} />
          <p className="text-xs text-gray-500 mt-1">Hasta el final de ese día. Lo normal es el mismo día del Paso 1: después las clases ya van en orden.</p></div>
        <label className="flex items-start gap-3 text-sm cursor-pointer">
          <input type="checkbox" name="open_now" defaultChecked className="mt-0.5 w-5 h-5" />
          <span><b>Abrir las inscripciones ahora</b><span className="block text-xs text-gray-500">Si lo desmarcas, el ciclo queda guardado sin publicar y lo abres cuando quieras.</span></span>
        </label>
      </section>

      {state?.error && <Alert kind="error">{state.error}</Alert>}
      <Submit />
    </form>
  );
}
