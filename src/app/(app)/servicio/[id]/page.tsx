import { notFound } from 'next/navigation';
import { siteUrl } from '@/lib/site';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { QrScreen } from '@/app/admin/sesiones/[id]/qr/ui';
import { AttendancePanel } from '@/app/admin/asistencia/ui';
import { vigilar } from '@/lib/supabase/vigilar';
import { qrExtras } from '@/lib/qr-extras';

export const metadata = { title: 'Código de asistencia' };

/**
 * La misma pantalla del QR del panel, aquí para un servidor de paso.
 * El permiso NO se decide aquí: la RPC open_attendance solo deja abrir a quien
 * sirve en ese paso. Esta página únicamente comprueba que la clase le toque,
 * para no mostrar una pantalla que después no va a funcionar.
 */
export default async function ServicioQrPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { supabase } = await requireUser();
  const { data: sessions } = await vigilar('app/(app)/servicio/[id]/get_servant_sessions', supabase.rpc('get_servant_sessions'));
  const mine = (sessions ?? []).find((s: any) => s.id === params.id);
  if (!mine) notFound();

  const { data: session } = await vigilar('app/(app)/servicio/[id]/course_sessions', supabase.from('course_sessions')
    .select('*, course_cycles(name)').eq('id', params.id).maybeSingle());
  if (!session) notFound();

  const { data: token } = await vigilar('app/(app)/servicio/[id]/attendance_tokens', supabase.from('attendance_tokens')
    .select('token,expires_at').eq('session_id', params.id).eq('revoked', false)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false }).limit(1).maybeSingle());

  const extras = await qrExtras(session.session_date);
  // Tanda C (27-nov-2026): el servidor de paso también corrige la asistencia a
  // mano. Su lista llega por get_session_roster (solo nombres); si la base dice
  // que no le toca, la sección simplemente no aparece.
  const { data: roster, error: rosterError } = await supabase.rpc('get_session_roster', { p_session: params.id });
  return (
    <div className="space-y-4">
      <Link href="/servicio" className="text-sm text-gray-500 inline-flex items-center gap-1">
        <ChevronLeft className="w-4 h-4" aria-hidden /> Volver a Mi servicio
      </Link>
      <QrScreen session={session} initialToken={token ?? null} siteUrl={siteUrl()} {...extras} volverA={null} />
      {!rosterError && roster && (
        <section className="space-y-2">
          <h2 className="font-bold text-lg">Corregir la asistencia a mano</h2>
          <p className="text-sm text-gray-600">Para quien vino y no pudo marcar con el QR, o para quitar un registro equivocado. Siempre con motivo: queda en el historial.</p>
          <AttendancePanel soloEstaClase sessions={[session]} selectedId={params.id}
            records={(roster as any).records ?? []} enrolled={(roster as any).enrolled ?? []} pendingRequests={[]} />
        </section>
      )}
    </div>
  );
}
