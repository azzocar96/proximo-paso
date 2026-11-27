import Link from 'next/link';
import { Scanner } from './scanner';
import { requireUser } from '@/lib/auth';
import { getActiveEnrollment, getProgress } from '@/lib/course';
import { todayInChurch } from '@/lib/tz';
import { fmtDate, fmtTime } from '@/lib/utils';

export const metadata = { title: 'Marcar asistencia' };

/**
 * La pestaña "Asistir". Si hoy hay clase, abre la cámara de una vez. Si no,
 * lo dice: antes se abría la cámara cualquier día sin explicar nada.
 */
export default async function EscanearPage() {
  const { supabase, user } = await requireUser();
  const enrollment = await getActiveEnrollment(supabase, user.id);
  const p = enrollment ? await getProgress(supabase, enrollment.id) : null;
  const hoy = todayInChurch();
  const claseHoy = p?.steps.find((s) => s.date === hoy && !s.attended);
  const proxima = p?.steps.find((s) => !s.attended && s.date && s.date > hoy);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Marcar asistencia</h1>
      {claseHoy
        ? <p className="text-gray-700">Hoy es <b>{claseHoy.name}</b>. Apunta la cámara al código QR de la pantalla del salón.</p>
        : p && proxima
          ? <p className="card text-sm text-gray-700">Hoy no tienes clase. Tu próxima clase es <b>{proxima.name}</b>, el {fmtDate(proxima.date)}{proxima.start_time ? ` a las ${fmtTime(proxima.start_time)}` : ''}. Ese día abre esta pantalla y escanea el código del salón.</p>
          : p
            ? <p className="card text-sm text-gray-700">No tienes clases pendientes. <Link href="/progreso" className="text-brand-600 underline">Ver mi avance</Link></p>
            : <p className="text-gray-700">Apunta la cámara al código QR de la pantalla del salón.</p>}
      <Scanner autoStart={!!claseHoy || !p} />
    </div>
  );
}
