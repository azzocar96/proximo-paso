import { requireUser } from '@/lib/auth';
import { vigilar } from '@/lib/supabase/vigilar';
import { NotificacionesUI, type Notificacion, type Anuncio } from './ui';

export const metadata = { title: 'Avisos' };

// Una sola pantalla para todo lo que la iglesia le dice a la persona: lo que es
// solo para ella (notificaciones) y lo que es para todos (anuncios). Antes eran
// dos pantallas con dos nombres, y cada anuncio generaba además una notificación.
export default async function NotificacionesPage() {
  const { supabase } = await requireUser();
  const [{ data }, { data: anns }] = await Promise.all([
    vigilar('app/(app)/notificaciones/get_my_notifications', supabase.rpc('get_my_notifications', { p_limit: 100 })),
    vigilar('app/(app)/notificaciones/announcements', supabase.from('announcements')
      .select('id,title,content,image_url,publish_at,priority')
      .order('priority', { ascending: false }).order('publish_at', { ascending: false }).limit(30)),
  ]);
  return <NotificacionesUI items={(data as Notificacion[] | null) ?? []} anuncios={(anns as Anuncio[] | null) ?? []} />;
}
