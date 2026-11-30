import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireComunidad } from '@/lib/comunidad';
import { todayInChurch } from '@/lib/tz';
import { FormEvento } from '../form';

export const metadata = { title: 'Crear evento' };

export default async function NuevoEventoPage() {
  const { supabase, tz } = await requireComunidad();
  const { data: scopes } = await supabase.rpc('get_my_event_scopes');
  const opciones = { general: Boolean(scopes?.general), ministries: (scopes?.ministries ?? []) as { id: string; name: string }[] };
  if (!opciones.general && opciones.ministries.length === 0) redirect('/eventos');
  return (
    <div className="space-y-5 max-w-xl">
      <Link href="/eventos" className="inline-flex items-center gap-1.5 py-2 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeft className="w-4 h-4" aria-hidden /> Eventos
      </Link>
      <h1 className="text-2xl font-extrabold">Crear evento</h1>
      <FormEvento opciones={opciones} minimo={`${todayInChurch(tz)}T00:00`} />
    </div>
  );
}
