import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { CambiarClaveForm } from './ui';
import { vigilar } from '@/lib/supabase/vigilar';
import { getSettings } from '@/lib/settings';
import { safeNext } from '@/lib/safe-next';

export const metadata = { title: 'Cambia tu contraseña' };
export const dynamic = 'force-dynamic';

/**
 * Pantalla obligatoria para quien entró con una clave temporal.
 * El middleware trae aquí a cualquiera con `must_change_password = true` y no
 * lo deja salir. Si alguien llega aquí sin tener la marca puesta, no hay nada
 * que hacer: se le devuelve a su inicio.
 */
export default async function CambiarClavePage(props: { searchParams: Promise<{ next?: string }> }) {
  const searchParams = await props.searchParams;
  const { supabase, user } = await requireUser();
  // Quien entró con clave temporal desde el QR sigue a su asistencia al cambiarla.
  const next = safeNext(searchParams?.next);
  const { data } = await vigilar('app/(auth)/cambiar-clave/profiles', supabase
    .from('profiles').select('must_change_password, first_name').eq('id', user.id).maybeSingle());
  if (!data?.must_change_password) redirect(next);

  const s = await getSettings(['church_contact']);
  const contacto = (s.church_contact ?? {}) as { email?: string; phone?: string };
  return <CambiarClaveForm nombre={data.first_name as string} contacto={contacto} next={next} />;
}
