import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { AjustesPush } from './ui';

export const metadata = { title: 'Notificaciones en el teléfono' };

export default async function AjustesNotificacionesPage() {
  const { supabase } = await requireUser();
  const [{ data: cfg }, { data: prefs, error }] = await Promise.all([
    supabase.rpc('get_push_config'),
    supabase.rpc('get_my_notification_prefs'),
  ]);
  if (error) console.error('[notificaciones/ajustes]', error.message);
  return (
    <div className="space-y-5 max-w-xl">
      <Link href="/notificaciones" className="inline-flex items-center gap-1.5 py-2 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeft className="w-4 h-4" aria-hidden /> Avisos
      </Link>
      <div>
        <h1 className="text-2xl font-extrabold">Notificaciones en el teléfono</h1>
        <p className="text-sm text-gray-600 mt-1">Te avisamos aunque la app esté cerrada. En la campana de la app siempre ves todo.</p>
      </div>
      <AjustesPush
        disponible={Boolean(cfg?.enabled && cfg?.public_key)}
        publicKey={(cfg?.public_key as string | null) ?? null}
        silenciadasInicial={((prefs?.muted as string[] | undefined) ?? [])}
      />
    </div>
  );
}
