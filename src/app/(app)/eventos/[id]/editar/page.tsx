import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireComunidad, firmarFotos } from '@/lib/comunidad';
import { utcToChurchLocal, todayInChurch } from '@/lib/tz';
import type { Evento } from '@/lib/eventos';
import { FormEvento } from '../../form';

export const metadata = { title: 'Editar evento' };

export default async function EditarEventoPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { supabase, tz } = await requireComunidad();
  const { data, error } = await supabase.rpc('get_event', { p_id: params.id });
  if (error || !data) notFound();
  const e = data as Evento;
  if (!e.can_manage || e.cancelled) redirect(`/eventos/${e.id}`);
  const fotos = e.image_path ? await firmarFotos(supabase, [e.image_path]) : {};
  return (
    <div className="space-y-5 max-w-xl">
      <Link href={`/eventos/${e.id}`} className="inline-flex items-center gap-1.5 py-2 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeft className="w-4 h-4" aria-hidden /> Volver al evento
      </Link>
      <h1 className="text-2xl font-extrabold">Editar evento</h1>
      <p className="text-sm text-gray-600">Si cambias la hora o el lugar, avisamos a quienes marcaron «Voy».</p>
      <FormEvento
        opciones={{ general: false, ministries: [] }}
        minimo={`${todayInChurch(tz)}T00:00`}
        inicial={{
          id: e.id, title: e.title, description: e.description, location: e.location, ministry_id: e.ministry_id,
          starts_local: utcToChurchLocal(e.starts_at, tz), ends_local: utcToChurchLocal(e.ends_at, tz),
          image_path: e.image_path, image_url: e.image_path ? fotos[e.image_path] ?? null : null,
        }}
      />
    </div>
  );
}
