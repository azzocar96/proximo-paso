import { getRegistrationPolicy } from '@/lib/actions/auth';
import { safeNext } from '@/lib/safe-next';
import { RegistroForm } from './ui';

export const metadata = { title: 'Crear cuenta' };

/**
 * Server Component: la política de edad se lee aquí y llega al formulario ya
 * resuelta. Antes se pedía desde un useEffect, lo que provocaba un parpadeo
 * (a un chico de 15 le aparecía por un instante el aviso de que no podía
 * registrarse) y una petición extra en cada montaje.
 * El `next` (p. ej. /a/<token> de quien escaneó el QR sin cuenta) se valida
 * aquí y viaja con el formulario para no perderse al crear la cuenta.
 */
export default async function RegistroPage(props: { searchParams: Promise<{ next?: string }> }) {
 const searchParams = await props.searchParams;
 const policy = (await getRegistrationPolicy()) ?? { min_age: 18, allow_minors: false };
 const next = safeNext(searchParams?.next, '');
 return <RegistroForm minAge={policy.min_age} allowMinors={policy.allow_minors} next={next} />;
}
