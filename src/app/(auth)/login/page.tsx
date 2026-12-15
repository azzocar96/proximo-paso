import { safeNext } from '@/lib/safe-next';
import { LoginForm } from './ui';

export const metadata = { title: 'Iniciar sesión' };

/**
 * Server Component: el `next` (a dónde volver después de entrar) se lee y se
 * valida aquí, en el servidor. Quien escaneó el QR sin sesión llega con
 * ?next=/a/<token> y tiene que aterrizar en su asistencia, no en /inicio.
 */
export default async function LoginPage(props: { searchParams: Promise<{ next?: string; error?: string }> }) {
 const searchParams = await props.searchParams;
 const next = safeNext(searchParams?.next, '');
 return <LoginForm next={next} linkError={searchParams?.error === 'enlace-invalido'} />;
}
