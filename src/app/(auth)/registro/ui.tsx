'use client';
import { useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { ShieldCheck } from 'lucide-react';
import { signUp } from '@/lib/actions/auth';
import { Alert } from '@/components/ui/Alert';
import { revisarCorreo } from '@/lib/email-typos';
import Link from 'next/link';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const ANIO_ACTUAL = new Date().getFullYear();

function Submit({ motivo }: { motivo: string | null }) {
  const { pending } = useFormStatus();
  return (
    <div className="space-y-2">
      <button className="btn-primary w-full" disabled={pending || !!motivo} aria-describedby={motivo ? 'motivo_bloqueo' : undefined}>
        {pending ? 'Creando cuenta…' : 'Crear cuenta'}
      </button>
      {/* Un botón apagado sin explicación parece una app rota: se dice qué falta. */}
      {motivo && <p id="motivo_bloqueo" className="text-sm text-gray-600 text-center">{motivo}</p>}
    </div>
  );
}

/** Edad cumplida. null si la fecha no existe o no es usable. */
function ageFrom(iso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [by, bm, bd] = iso.split('-').map(Number);
  const probe = new Date(Date.UTC(by, bm - 1, bd));
  // Si la fecha no existe (31 de febrero), el viaje de ida y vuelta no coincide.
  if (probe.getUTCMonth() + 1 !== bm || probe.getUTCDate() !== bd) return null;
  const now = new Date();
  let age = now.getFullYear() - by;
  if (now.getMonth() + 1 < bm || (now.getMonth() + 1 === bm && now.getDate() < bd)) age--;
  return age;
}

export function RegistroForm({ minAge, allowMinors, next = '' }: { minAge: number; allowMinors: boolean; next?: string }) {
  const [state, action] = useFormState(signUp, null);
  const qs = next ? `?next=${encodeURIComponent(next)}` : '';
  const [birth, setBirth] = useState('');
  const [alreadyMember, setAlreadyMember] = useState(false);
  const [dia, setDia] = useState(''); const [mes, setMes] = useState(''); const [anio, setAnio] = useState('');
  const [verClave, setVerClave] = useState(false);
  const fecha = (d: string, m: string, y: string) => {
    setDia(d); setMes(m); setAnio(y);
    setBirth(d && m && y ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '');
  };
  // El correo es la llave de la cuenta y aquí nadie lo verifica por correo:
  // se escribe dos veces y se avisa de los errores de dedo (.coom, gmial…).
  const [email, setEmail] = useState('');
  const [email2, setEmail2] = useState('');
  const [emailOk, setEmailOk] = useState(false);
  const revision = revisarCorreo(email);
  const noCoinciden = email2.length > 0 && email.trim().toLowerCase() !== email2.trim().toLowerCase();

  const age = ageFrom(birth);
  const invalidDate = birth.length === 10 && age === null;
  const futureDate = age !== null && age < 0;
  const isMinor = age !== null && age >= 0 && age < minAge;
  const tooYoungToRegister = isMinor && !allowMinors;
  const needsGuardian = isMinor && allowMinors;

  // Toda pantalla que termina una acción dice a dónde seguir (regla del 18-sep):
  // antes el éxito era solo un aviso, sin botón, y quien venía del QR se quedaba ahí.
  if (state?.success) {
    const destino = state.next ?? '/inicio';
    return (
      <div className="space-y-4">
        <Alert kind="success">{state.success}</Alert>
        <Link href={destino} className="btn-primary w-full text-center block">
          {next.startsWith('/a/') ? 'Seguir a mi asistencia' : 'Entrar a la app'}
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <h2 className="text-xl font-bold">Crear cuenta</h2>
      {state?.error && <Alert kind="error">{state.error}</Alert>}
      <input type="hidden" name="next" value={next} />
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="first_name">Nombre *</label>
          <input className="input" id="first_name" name="first_name" autoComplete="given-name" required /></div>
        <div><label className="label" htmlFor="middle_name">Segundo nombre</label>
          <input className="input" id="middle_name" name="middle_name" autoComplete="additional-name" /></div>
      </div>
      <div><label className="label" htmlFor="last_name">Apellido *</label>
        <input className="input" id="last_name" name="last_name" autoComplete="family-name" required /></div>

      <div>
        {/* Tres listas en vez del calendario: en Android el calendario obliga a retroceder décadas mes a mes. */}
        <fieldset aria-describedby="birth_help">
          <legend className="label">Fecha de nacimiento *</legend>
          <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
            <select className="input" aria-label="Día" autoComplete="bday-day" value={dia} onChange={(e) => fecha(e.target.value, mes, anio)}>
              <option value="">Día</option>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select className="input" aria-label="Mes" autoComplete="bday-month" value={mes} onChange={(e) => fecha(dia, e.target.value, anio)}>
              <option value="">Mes</option>
              {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <select className="input" aria-label="Año" autoComplete="bday-year" value={anio} onChange={(e) => fecha(dia, mes, e.target.value)}>
              <option value="">Año</option>
              {Array.from({ length: 101 }, (_, i) => ANIO_ACTUAL - i).map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <input type="hidden" name="birth_date" value={birth} />
        </fieldset>
        <p id="birth_help" className="text-xs text-gray-500 mt-1">Para saludarte en tu cumpleaños. Nunca mostramos el año ni tu edad.</p>
        {invalidDate && <p className="text-xs text-red-600 mt-1">Esa fecha no existe. Revísala, por favor.</p>}
        {futureDate && <p className="text-xs text-red-600 mt-1">Esa fecha está en el futuro. Revísala, por favor.</p>}
      </div>

      {tooYoungToRegister && (
        <Alert kind="error">
          Para registrarte por tu cuenta necesitas tener al menos {minAge} años. Si quieres ser parte del curso,
          pide a tu representante que hable con el equipo pastoral o escríbenos (los datos están en{' '}
          <a href="/ayuda" className="underline">Ayuda</a>): te inscribimos igual, solo que de la mano de un adulto.
        </Alert>
      )}

      {needsGuardian && (
        <section className="card space-y-3 border-brand-200/70 bg-brand-50/40">
          <p className="text-sm font-semibold inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-brand-700" aria-hidden /> Datos de tu representante
          </p>
          <p className="text-xs text-gray-600">
            Como tienes menos de {minAge} años, necesitamos los datos de tu papá, mamá o representante,
            y su permiso para que participes. Los cuatro datos son obligatorios.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="guardian_first_name">Su nombre *</label>
              <input className="input" id="guardian_first_name" name="guardian_first_name" autoComplete="off" required /></div>
            <div><label className="label" htmlFor="guardian_last_name">Su apellido *</label>
              <input className="input" id="guardian_last_name" name="guardian_last_name" autoComplete="off" required /></div>
          </div>
          <div>
            <label className="label" htmlFor="guardian_email">Su correo electrónico *</label>
            <input className="input" id="guardian_email" name="guardian_email" type="email" autoComplete="off"
              required aria-describedby="guardian_email_help" />
            <p id="guardian_email_help" className="text-xs text-gray-600 mt-1">
              Tiene que ser el correo de tu representante, no el tuyo. Ahí le llega el permiso que tiene que dar
              para que tu cuenta funcione, y ahí le avisamos cuando pase algo importante.
            </p>
          </div>
          <div>
            <label className="label" htmlFor="guardian_phone">Su teléfono *</label>
            <input className="input" id="guardian_phone" name="guardian_phone" type="tel" inputMode="tel"
              autoComplete="off" required placeholder="407-555-0123" />
          </div>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="guardian_consent" className="mt-1 w-5 h-5" required />
            <span>Mi representante conoce y autoriza mi participación en el curso. *</span>
          </label>
          <p className="text-xs text-gray-600">
            Tu cuenta se crea de una vez, pero queda esperando a que tu representante dé el permiso.
            Hasta entonces no podrás inscribirte a un ciclo ni marcar asistencia.
          </p>
        </section>
      )}

      <div><label className="label" htmlFor="email">Correo electrónico *</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" required
          value={email} onChange={(e) => { setEmail(e.target.value); setEmailOk(false); }} aria-describedby="email_help" />
        <p id="email_help" className="text-xs text-gray-500 mt-1">Con este correo vas a entrar siempre. Escríbelo con cuidado: no te enviamos un correo para confirmarlo.</p>
        {revision.sugerencia && (
          <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm space-y-2">
            <p>{revision.imposible ? 'Ese correo tiene un error al final.' : 'Ese correo parece tener un error.'} ¿Quisiste escribir <b>{revision.sugerencia}</b>?</p>
            <button type="button" className="btn-secondary !py-2 w-full" onClick={() => { setEmail(revision.sugerencia!); setEmail2(''); }}>Sí, corregirlo</button>
            {!revision.imposible && (
              <label className="flex items-start gap-2 text-xs text-gray-700">
                <input type="checkbox" name="email_ok" className="mt-0.5 w-5 h-5" checked={emailOk} onChange={(e) => setEmailOk(e.target.checked)} />
                <span>No, mi correo está bien escrito así.</span>
              </label>
            )}
          </div>
        )}
      </div>
      <div><label className="label" htmlFor="email_confirm">Repite tu correo *</label>
        <input className="input" id="email_confirm" name="email_confirm" type="email" autoComplete="off" inputMode="email" autoCapitalize="none" required
          value={email2} onChange={(e) => setEmail2(e.target.value)} onPaste={(e) => e.preventDefault()} />
        {noCoinciden && <p className="text-xs text-red-600 mt-1">Los dos correos no son iguales. Revísalos.</p>}
      </div>
      <div><label className="label" htmlFor="password">Contraseña * (mínimo 8 caracteres)</label>
        <div className="relative">
          <input className="input pr-24" id="password" name="password" type={verClave ? 'text' : 'password'} minLength={8} autoComplete="new-password" required />
          <button type="button" className="absolute inset-y-0 right-0 px-3 text-sm font-medium text-brand-700" onClick={() => setVerClave(!verClave)}>{verClave ? 'Ocultar' : 'Mostrar'}</button>
        </div>
        <p className="text-xs text-gray-500 mt-1">Anótala o guárdala en tu teléfono: es la que usarás siempre.</p></div>
      {/* Fase 3f: levantar la mano. Marcarlo NO da acceso a nada todavía —
          queda pendiente de que un director o el administrador lo confirmen.
          Los campos se ocultan con CSS, nunca se desmontan: si se desmontan no
          llegan en el FormData (lección de la auditoría de la fase 3e). */}
      <section className="rounded-xl border border-gray-200 p-3 space-y-3">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="already_member" className="mt-1 w-5 h-5"
            checked={alreadyMember} onChange={(e) => setAlreadyMember(e.target.checked)} />
          <span>
            <b>Ya hice el curso y soy parte activa de la iglesia</b>
            <span className="block text-xs text-gray-500 mt-0.5">
              Márcalo solo si ya completaste los cuatro pasos antes de que existiera esta app. Un director o el
              equipo pastoral lo confirmará; mientras tanto usarás la app como todos los demás.
            </span>
          </span>
        </label>
        <div className={alreadyMember ? '' : 'hidden'}>
          <label className="label" htmlFor="member_note">¿Cuándo y con quién lo hiciste? (opcional)</label>
          <input className="input" id="member_note" name="member_note" maxLength={500}
            placeholder="Ej.: en 2019, con el pastor Luis" />
          <p className="text-xs text-gray-500 mt-1">Ayuda a quien lo revise a reconocerte más rápido.</p>
        </div>
      </section>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="privacy_consent" className="mt-1 w-5 h-5" required />
        <span>Acepto la <Link href="/privacidad" target="_blank" className="text-brand-700 underline">política de privacidad</Link> y el uso de mis datos para el curso. *</span>
      </label>
      <Submit motivo={
        !birth ? 'Elige tu fecha de nacimiento para continuar.'
        : invalidDate || futureDate ? 'Revisa tu fecha de nacimiento.'
        : tooYoungToRegister ? 'Lee el aviso sobre la edad, arriba.'
        : noCoinciden ? 'Los dos correos tienen que ser iguales.'
        : revision.imposible ? 'Corrige tu correo para continuar.'
        : revision.sugerencia && !emailOk ? 'Confirma si tu correo está bien escrito.'
        : null} />
      <p className="text-sm text-center">¿Ya tienes cuenta? <Link className="text-brand-700 underline" href={`/login${qs}`}>Inicia sesión</Link></p>
    </form>
  );
}
