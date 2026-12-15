import { notFound } from 'next/navigation';
import { siteUrl } from '@/lib/site';
import { requireStaff } from '@/lib/auth';
import { QrScreen } from './ui';
import { vigilar } from '@/lib/supabase/vigilar';
import { qrExtras } from '@/lib/qr-extras';

export const metadata = { title: 'Pantalla QR' };
export default async function QrPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { supabase } = await requireStaff();
  const { data: session } = await vigilar('app/admin/sesiones/[id]/qr/course_sessions', supabase.from('course_sessions')
    .select('*, course_cycles(name)').eq('id', params.id).maybeSingle());
  if (!session) notFound();
  const { data: token } = await vigilar('app/admin/sesiones/[id]/qr/attendance_tokens', supabase.from('attendance_tokens')
    .select('token,expires_at').eq('session_id', params.id).eq('revoked', false)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false }).limit(1).maybeSingle());
  const extras = await qrExtras(session.session_date);
  return <QrScreen session={session} initialToken={token ?? null} siteUrl={siteUrl()} {...extras}
    volverA={{ href: `/admin/ciclos/${session.cycle_id}`, texto: 'Volver al ciclo' }} />;
}
