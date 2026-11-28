'use client';
import { PartyPopper, Frown, MapPin, CheckCircle2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Alert } from '@/components/ui/Alert';
import { enrollByToken } from '@/lib/actions/course';

type Result = { ok: boolean; code: string; message: string; step?: number; accuracy?: number };
type Phase = 'idle' | 'locating' | 'sending' | 'done';

// La salida de siempre cuando el teléfono no coopera: nadie se queda sin su asistencia.
const PIDE_AYUDA = 'Si no lo logras, avísale a quien atiende la clase: te puede registrar a mano.';

/** Qué hacer después de cada resultado. Toda pantalla dice a dónde seguir (regla del 18-sep). */
function siguientePaso(r: Result): string | null {
  switch (r.code) {
    case 'prerequisite_pending':
      return r.step === 4
        ? 'Para el Paso 4 necesitas tener el test y el formulario Dream Team listos (se hacen después del Paso 3). Complétalos aquí mismo y vuelve a escanear.'
        : 'Las clases van en orden y te falta la anterior. Si sí fuiste, pídele a quien atiende la clase que la registre a mano y vuelve a escanear. En "Ver mi avance" ves qué te falta.';
    case 'low_accuracy':
      return (r.accuracy ?? 0) > 500
        ? 'Tu teléfono está dando una ubicación aproximada. Activa la "Ubicación exacta" (iPhone: Ajustes › Privacidad › Localización › tu navegador › Ubicación exacta; Android: mantén pulsado el ícono de ubicación › Usar ubicación precisa) e intenta de nuevo. ' + PIDE_AYUDA
        : 'Acércate a una ventana o a la puerta del salón e intenta de nuevo. ' + PIDE_AYUDA;
    case 'out_of_radius':
      return 'Si ya estás en el salón, espera unos segundos a que el GPS se ajuste e intenta de nuevo. ' + PIDE_AYUDA;
    case 'denied':
      return 'Tienes que permitir la ubicación a esta página. iPhone: Ajustes › Privacidad › Localización › tu navegador › "Al usar la app". Android: toca el candado junto a la dirección › Permisos › Ubicación › Permitir. Luego vuelve aquí. ' + PIDE_AYUDA;
    case 'no_location':
      return 'Revisa que la ubicación del teléfono esté encendida e intenta de nuevo. ' + PIDE_AYUDA;
    case 'expired_token':
      return 'Escanea el código que está en pantalla ahora mismo (cuando se renueva, el anterior deja de servir).';
    case 'not_enrolled':
      return 'Si hoy es el Paso 1, es un toque: te inscribimos al curso y marcamos tu asistencia. Si el curso ya empezó, no se puede entrar a mitad de camino y te avisamos cuando abra el próximo.';
    case 'session_closed':
      return 'Si llegaste a la clase, avísale a quien la atiende para que te registre a mano.';
    case 'error':
      return 'Revisa tu conexión e intenta de nuevo. ' + PIDE_AYUDA;
    default:
      return null;
  }
}

export function CheckIn({ token }: { token: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<Result | null>(null);
  const [inscribiendo, setInscribiendo] = useState(false);
  const arranco = useRef(false);

  // Si el teléfono ya dio permiso de ubicación antes, no hace falta otro toque:
  // se marca la asistencia al abrir la pantalla.
  useEffect(() => {
    if (arranco.current) return;
    const permisos = (navigator as any).permissions;
    if (!permisos?.query) return;
    permisos.query({ name: 'geolocation' }).then((p: any) => {
      if (p.state === 'granted' && !arranco.current) { arranco.current = true; go(); }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function inscribirYMarcar() {
    setInscribiendo(true);
    const r = await enrollByToken(token);
    setInscribiendo(false);
    if (r?.error) { setResult({ ok: false, code: 'enroll_failed', message: r.error }); return; }
    go();
  }

  async function enviar(pos: GeolocationPosition) {
    setPhase('sending');
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc('register_attendance', {
        p_token: token,
        p_lat: pos.coords.latitude,
        p_lon: pos.coords.longitude,
        p_accuracy: pos.coords.accuracy,
      });
      if (error) {
        // P0001 = mensaje escrito para personas por la base (p. ej. el del menor
        // sin autorización). Lo demás sí es un problema de conexión.
        setResult({ ok: false, code: 'error', message: error.code === 'P0001' ? error.message : 'No pudimos conectar con la app. Revisa tu internet e intenta de nuevo.' });
      } else {
        setResult({ ...(data as Result), accuracy: pos.coords.accuracy });
        if ((data as Result)?.ok) router.refresh();
      }
    } catch {
      setResult({ ok: false, code: 'error', message: 'Algo falló al registrar tu asistencia.' });
    }
    setPhase('done');
  }

  function go() {
    setResult(null);
    if (!('geolocation' in navigator)) {
      setResult({ ok: false, code: 'no_location', message: 'Este navegador no puede darnos tu ubicación.' });
      setPhase('done'); return;
    }
    setPhase('locating');
    const pedir = (alta: boolean) => navigator.geolocation.getCurrentPosition(
      enviar,
      (err) => {
        // Bajo techo, la alta precisión a veces no llega a tiempo: un segundo
        // intento sin ella suele bastar (la base igual exige la precisión mínima).
        if (alta && err.code === err.TIMEOUT) { pedir(false); return; }
        if (err.code === err.PERMISSION_DENIED) {
          setResult({ ok: false, code: 'denied', message: 'El permiso de ubicación está bloqueado para esta página.' });
        } else {
          setResult({ ok: false, code: 'no_location', message: 'No pudimos obtener tu ubicación.' });
        }
        setPhase('done');
      },
      { enableHighAccuracy: alta, timeout: alta ? 15000 : 20000, maximumAge: alta ? 0 : 30000 },
    );
    pedir(true);
  }

  if (result) {
    const yaEstaba = result.code === 'duplicate';
    const bien = result.ok || yaEstaba;
    const hint = siguientePaso(result);
    const reintentar = ['no_location', 'denied', 'low_accuracy', 'out_of_radius', 'error'].includes(result.code);
    return (
      <div className={`card text-center space-y-4 ${bien ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
        <span className={`mx-auto flex items-center justify-center w-14 h-14 rounded-2xl ${bien ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
          {result.ok ? <PartyPopper className="w-7 h-7" aria-hidden /> : yaEstaba ? <CheckCircle2 className="w-7 h-7" aria-hidden /> : <Frown className="w-7 h-7" aria-hidden />}
        </span>
        <p className="font-bold text-lg">{yaEstaba ? 'Listo: tu asistencia a esta clase ya estaba registrada.' : result.code === 'not_enrolled' ? 'Te falta inscribirte al curso' : result.message}</p>
        {hint && !bien && <p className="text-sm text-gray-700 text-left">{hint}</p>}
        <div className="grid gap-2">
          {bien && <Link href="/progreso" className="btn-primary w-full">Ver mi avance</Link>}
          {!bien && reintentar && <button className="btn-primary w-full" onClick={go}>Intentar de nuevo</button>}
          {!bien && result.code === 'expired_token' && <Link href="/escanear" className="btn-primary w-full">Escanear de nuevo</Link>}
          {!bien && result.code === 'prerequisite_pending' && result.step === 4 && (
            <>
              <Link href="/test" className="btn-primary w-full">Hacer el test</Link>
              <Link href="/dream-team" className="btn-secondary w-full">Llenar el Dream Team</Link>
            </>
          )}
          {!bien && result.code === 'prerequisite_pending' && <Link href="/progreso" className={result.step === 4 ? 'btn-secondary w-full' : 'btn-primary w-full'}>Ver mi avance</Link>}
          {!bien && result.code === 'prerequisite_pending' && <button className="btn-secondary w-full" onClick={go}>Volver a intentar</button>}
          {!bien && result.code === 'not_enrolled' && (
            <button className="btn-primary w-full" disabled={inscribiendo} onClick={inscribirYMarcar}>{inscribiendo ? 'Inscribiéndote…' : 'Inscribirme y marcar mi asistencia'}</button>
          )}
          <Link href="/inicio" className="btn-secondary w-full">Volver al inicio</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="card text-center space-y-4">
      <span className="mx-auto flex items-center justify-center w-14 h-14 rounded-2xl bg-brand-50 text-brand-700"><MapPin className="w-7 h-7" aria-hidden /></span>
      <p className="text-gray-700">
        Comprobamos que estás en el salón. Tu ubicación <strong>no se guarda</strong>.
      </p>
      <button className="btn-primary w-full" onClick={go} disabled={phase !== 'idle' && phase !== 'done'}>
        {phase === 'locating' ? 'Buscando tu ubicación…' : phase === 'sending' ? 'Marcando…' : 'Marcar mi asistencia'}
      </button>
      {phase === 'locating' && <Alert kind="info">Si tu teléfono lo pide, toca "Permitir" para compartir tu ubicación.</Alert>}
    </div>
  );
}
