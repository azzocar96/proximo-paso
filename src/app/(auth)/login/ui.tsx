'use client';
import { useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { signIn } from '@/lib/actions/auth';
import { Alert } from '@/components/ui/Alert';
import Link from 'next/link';

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn-primary w-full" disabled={pending}>{pending ? 'Entrando…' : 'Iniciar sesión'}</button>;
}

/** `next` llega ya validado desde el servidor ('' = sin destino pendiente). */
export function LoginForm({ next, linkError }: { next: string; linkError?: boolean }) {
  const [state, action] = useFormState(signIn, null);
  const qs = next ? `?next=${encodeURIComponent(next)}` : '';
  const vieneDelQR = next.startsWith('/a/');
  const [verClave, setVerClave] = useState(false);
  return (
    <form action={action} className="space-y-4">
      <h2 className="text-xl font-bold">Iniciar sesión</h2>
      {vieneDelQR && !state?.error && (
        <Alert kind="info">Entra con tu cuenta y marcamos tu asistencia enseguida. ¿Primera vez? Toca «Soy nuevo»: el código no se pierde.</Alert>
      )}
      {linkError && !state?.error && <Alert kind="error">Ese enlace ya no es válido o venció. Inicia sesión con tu correo y tu contraseña.</Alert>}
      {state?.error && <Alert kind="error">{state.error}</Alert>}
      <input type="hidden" name="next" value={next} />
      <div><label className="label" htmlFor="email">Correo electrónico</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required /></div>
      <div><label className="label" htmlFor="password">Contraseña</label>
        <div className="relative">
          <input className="input pr-24" id="password" name="password" type={verClave ? 'text' : 'password'} autoComplete="current-password" required />
          <button type="button" className="absolute inset-y-0 right-0 px-3 text-sm font-medium text-brand-700" onClick={() => setVerClave(!verClave)}>{verClave ? 'Ocultar' : 'Mostrar'}</button>
        </div></div>
      <Submit />
      <Link className="btn-secondary w-full" href={`/registro${qs}`}>Soy nuevo: crear mi cuenta</Link>
      <div className="text-sm text-center space-y-1">
        <p><Link className="inline-block py-2 text-brand-700 underline" href="/recuperar">Olvidé mi contraseña</Link></p>
        <p className="text-gray-500">¿Algo no te funciona? <Link className="underline hover:text-gray-700" href="/ayuda">Mira la ayuda</Link></p>
      </div>
    </form>
  );
}
