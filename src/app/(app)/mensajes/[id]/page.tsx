import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { vigilar } from '@/lib/supabase/vigilar';
import { HiloUI, type Hilo } from './ui';

export const metadata = { title: 'Conversación' };

export default async function HiloPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { supabase, user } = await requireUser();
  // get_conversation también marca como leído lo que me mandaron: abrir es leer.
  const { data, error } = await vigilar('app/(app)/mensajes/[id]/get_conversation', supabase.rpc('get_conversation', { p_conv: params.id }));
  if (error) return (
    <div className="card text-center space-y-3">
      <p className="font-semibold">No pudimos abrir esta conversación ahora.</p>
      <p className="text-sm text-gray-600">Intenta de nuevo en un momento.</p>
      <Link href="/mensajes" className="btn-primary">Volver a Mensajes</Link>
    </div>
  );
  if (!data) notFound();
  return <HiloUI hilo={data as Hilo} userId={user.id} />;
}
