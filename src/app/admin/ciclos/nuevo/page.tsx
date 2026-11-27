import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { getSettings, arr, str } from '@/lib/settings';
import { validTz, todayInChurch } from '@/lib/tz';
import { QuickCycleForm } from './quick';

export const metadata = { title: 'Nuevo ciclo' };

/** "4:30 PM" → "16:30". Si no se entiende, cadena vacía (el campo queda por llenar). */
function a24h(texto: string): string {
  const m = /^\s*(\d{1,2}):(\d{2})\s*([ap])\.?\s*m\.?\s*$/i.exec(texto);
  if (!m) return /^\d{2}:\d{2}$/.test(texto.trim()) ? texto.trim() : '';
  let h = Number(m[1]) % 12;
  if (m[3].toLowerCase() === 'p') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}
function masMinutos(hhmm: string, min: number): string {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const t = Math.min(h * 60 + m + min, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export default async function NuevoCicloPage() {
  await requireAdmin();
  const s = await getSettings(['church_timezone', 'step_names', 'program_schedule', 'class_location', 'course_name', 'church_address']);
  const tz = validTz(s.church_timezone);
  const horario = (s.program_schedule ?? {}) as { time?: string; duration_min?: number };
  const inicio = a24h(String(horario.time ?? ''));
  const loc = (s.class_location ?? null) as { name?: string; address?: string; latitude?: number; longitude?: number; radius_m?: number } | null;
  const lugar = loc && typeof loc.latitude === 'number' && typeof loc.longitude === 'number'
    ? { name: loc.name ?? '', address: loc.address || str(s, 'church_address', ''), radius: loc.radius_m ?? 150 } : null;
  return (
    <div className="space-y-5 max-w-xl">
      <Link href="/admin/ciclos" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800"><ArrowLeft className="w-4 h-4" aria-hidden /> Volver a ciclos</Link>
      <div>
        <h1 className="text-2xl font-extrabold">Nuevo ciclo</h1>
        <p className="text-sm text-gray-600">Un ciclo son las cuatro clases de un mes. Solo necesitas las fechas y la hora.</p>
      </div>
      <QuickCycleForm hoy={todayInChurch(tz)} courseName={str(s, 'course_name', 'Próximo Paso')} stepNames={arr<string>(s, 'step_names')}
        startTime={inicio} endTime={masMinutos(inicio, Number(horario.duration_min) || 20)} lugar={lugar} />
    </div>
  );
}
