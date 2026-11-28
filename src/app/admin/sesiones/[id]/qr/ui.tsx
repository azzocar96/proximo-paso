'use client';
import Link from 'next/link';
import { QrCode, Maximize, ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { openAttendance, closeAttendance } from '@/lib/actions/admin';
import { createClient } from '@/lib/supabase/client';
import { Alert } from '@/components/ui/Alert';
import { vigilar } from '@/lib/supabase/vigilar';

type Att = { id: string; recorded_at: string; method: string; profiles: { first_name: string; last_name: string } | null };

export function QrScreen({ session, initialToken, siteUrl, ttlInicial = 30, fechaAviso = null, volverA = null }: {
  session: any; initialToken: { token: string; expires_at: string } | null; siteUrl: string;
  /** Minutos del ajuste "Cuánto dura el QR" (antes la pantalla siempre mandaba 30). */
  ttlInicial?: number;
  /** Si la clase NO es hoy, el aviso para mostrar antes del botón (el QR solo abre ese día). */
  fechaAviso?: string | null;
  /** A dónde vuelve el enlace de arriba; null = sin enlace (la página ya trae el suyo). */
  volverA?: { href: string; texto: string } | null;
}) {
  const [token, setToken] = useState(initialToken);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [ttl, setTtl] = useState(ttlInicial);
  const [sinRed, setSinRed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [attendance, setAttendance] = useState<Att[]>([]);
  const [full, setFull] = useState(false);
  const [generating, setGenerating] = useState(false);
  const generatingRef = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const vivo = !!token && new Date(token.expires_at).getTime() > now;

  // Pantalla encendida mientras el QR está vivo: si el teléfono o la tableta se
  // bloquean solos, el código desaparece mientras la gente intenta escanear.
  // Donde el navegador no lo permite, no pasa nada (se ignora en silencio).
  useEffect(() => {
    if (!vivo) return;
    let lock: any = null;
    const pedir = async () => {
      try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* sin soporte */ }
    };
    pedir();
    const alVolver = () => { if (document.visibilityState === 'visible') pedir(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { document.removeEventListener('visibilitychange', alVolver); try { lock?.release(); } catch { /* nada */ } };
  }, [vivo]);

  const base = siteUrl || (typeof window !== 'undefined' ? window.location.origin : '');

  useEffect(() => {
    if (!token) { setQrUrl(null); return; }
    QRCode.toDataURL(`${base}/a/${token.token}`, { width: 720, margin: 2 }).then(setQrUrl);
  }, [token, base]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadAttendance = useCallback(async () => {
    const supabase = createClient();
    // attendance_records tiene DOS claves hacia profiles (user_id y recorded_by):
    // sin nombrar la relación, PostgREST responde PGRST201 y la lista salía
    // siempre vacía ("0 asistentes") aunque la gente estuviera marcando.
    // Solo las válidas: una solicitud pendiente no es una asistencia.
    // Si el internet parpadea, la consulta vuelve con error y data = null. Antes
    // eso se leía como "no hay código" y la pantalla borraba un QR vigente y
    // decía que otro lo había cerrado. Ahora un error deja todo como estaba.
    let r1;
    try {
      r1 = await vigilar('app/admin/sesiones/[id]/qr/ui/attendance_records', supabase.from('attendance_records')
        .select('id,recorded_at,method, profiles!attendance_records_user_id_fkey(first_name,last_name)')
        .eq('session_id', session.id).eq('result', 'valid').order('recorded_at', { ascending: false }));
    } catch { setSinRed(true); return; }
    if (r1.error) { setSinRed(true); return; }
    setAttendance((r1.data as any) ?? []);
    if (generatingRef.current) return; // no pisar el código que se está generando

    // Fase 3g: ahora dos personas pueden abrir la asistencia de la misma clase
    // (un servidor del ciclo y un servidor del paso), y abrir revoca el código
    // anterior. Sin esto, uno seguiría proyectando un código muerto con su
    // cuenta atrás en verde mientras la gente escanea sin que pase nada.
    let r2;
    try {
      r2 = await vigilar('app/admin/sesiones/[id]/qr/ui/attendance_tokens', supabase.from('attendance_tokens')
        .select('token,expires_at').eq('session_id', session.id).eq('revoked', false)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false }).limit(1).maybeSingle());
    } catch { setSinRed(true); return; }
    if (r2.error) { setSinRed(true); return; }
    setSinRed(false);
    const live = r2.data;
    setToken((prev) => {
      const vivo = (live as any) ?? null;
      if (prev?.token === vivo?.token) return prev;
      if (prev && vivo && prev.token !== vivo.token) {
        setStale('Otra persona generó un código nuevo. Este es el que vale ahora.');
      } else if (prev && !vivo) {
        // Si el código ya pasó su hora, venció solo: no es que "otro lo cerró".
        const vencio = new Date(prev.expires_at).getTime() <= Date.now() + 5000;
        if (vencio) { setStale(null); return prev; }
        setStale('La asistencia se cerró desde otro dispositivo.');
      } else {
        setStale(null);
      }
      return vivo;
    });
  }, [session.id]);

  useEffect(() => {
    loadAttendance();
    const t = setInterval(loadAttendance, 5000);
    return () => clearInterval(t);
  }, [loadAttendance]);

  const remaining = token ? Math.max(0, Math.floor((new Date(token.expires_at).getTime() - now) / 1000)) : 0;
  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');

  // Un doble toque hacía dos llamadas y la segunda revocaba el código de la
  // primera. Mientras genera, el botón queda bloqueado y el sondeo no pisa.
  async function generate() {
    if (generatingRef.current) return;
    generatingRef.current = true; setGenerating(true);
    setError(null); setStale(null);
    try {
      const r = await openAttendance(session.id, ttl);
      if (r.error) setError(r.error);
      else setToken({ token: r.token!, expires_at: r.expires_at! });
    } catch {
      setError('No hay conexión: el código no se generó. Revisa el internet e intenta de nuevo.');
    } finally {
      generatingRef.current = false; setGenerating(false);
    }
  }
  async function close() {
    if (!confirm('¿Cerrar la asistencia ahora? Quien no haya escaneado ya no podrá hacerlo. (Si no lo cierras, el código vence solo.)')) return;
    setError(null); setStale(null);
    try {
      const r = await closeAttendance(session.id);
      if (r?.error) setError(r.error);
      else setToken(null);
    } catch {
      setError('No hay conexión: la asistencia NO se cerró. Intenta de nuevo cuando vuelva el internet.');
    }
  }

  return (
    <div ref={wrapRef} className={full ? 'fixed inset-0 z-50 bg-white overflow-auto p-6' : 'space-y-5'}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          {!full && volverA && (
            <Link href={volverA.href} className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-800 mb-1">
              <ArrowLeft className="w-4 h-4" aria-hidden /> {volverA.texto}
            </Link>
          )}
          <h1 className="text-2xl font-extrabold">{session.course_cycles?.name} · Paso {session.step_number}</h1>
          <p className="text-sm text-gray-500">{session.name}</p>
        </div>
        <button className="btn-secondary !py-2" onClick={() => setFull(!full)}>{full ? 'Salir de pantalla completa' : <><Maximize className="w-4 h-4" aria-hidden /> Pantalla completa</>}</button>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {sinRed && <Alert kind="info">Sin conexión, reintentando… El código sigue sirviendo mientras no venza.</Alert>}
      {stale && <Alert kind="info">{stale}</Alert>}

      <div className={`grid ${full ? 'md:grid-cols-2 gap-8 items-start mt-6' : 'md:grid-cols-2 gap-5'}`}>
        <div className="card text-center space-y-4">
          {token && remaining > 0 && qrUrl ? (
            <>
              <img src={qrUrl} alt="Código QR de asistencia" className="mx-auto w-full max-w-md rounded-xl" />
              <p className={`font-mono font-bold ${remaining < 60 ? 'text-red-600' : 'text-gray-700'} text-3xl`}>{mm}:{ss}</p>
              <p className="text-sm text-gray-500">El QR vence automáticamente. Los participantes lo escanean desde la app o con su cámara.</p>
              <div className="flex gap-2 justify-center">
                <button className="btn-secondary !py-2" onClick={() => {
                  if (confirm('¿Generar un código nuevo? El actual deja de servir al instante.')) generate();
                }} disabled={generating}>{generating ? 'Generando…' : 'Regenerar'}</button>
                <button className="btn-danger !py-2" onClick={close}>Cerrar asistencia</button>
              </div>
            </>
          ) : (
            <>
              <QrCode className="w-14 h-14 text-gray-300 mx-auto" aria-hidden />
              <p className="font-semibold">{token && remaining === 0 ? 'El QR venció. Si todavía falta gente, abre uno nuevo.' : 'La asistencia está cerrada.'}</p>
              {fechaAviso && <Alert kind="info">{fechaAviso}</Alert>}
              <div className="flex items-center gap-2 justify-center">
                <label className="text-sm">Duración:</label>
                <select className="input !w-auto !py-2" value={ttl} onChange={(e) => setTtl(Number(e.target.value))}>
                  {[5, 10, 15, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} min</option>)}
                </select>
              </div>
              <button className="btn-primary w-full" onClick={generate} disabled={generating}>
                {generating ? 'Generando el QR…' : 'Abrir asistencia y generar QR'}
              </button>
            </>
          )}
        </div>

        <div className="card">
          <div className="flex justify-between items-center mb-3">
            <h2 className="font-bold">Registros en vivo</h2>
            <span className="badge bg-brand-50 text-brand-700">{attendance.length} asistentes</span>
          </div>
          <ul className="divide-y max-h-96 overflow-auto">
            {attendance.map((a) => (
              <li key={a.id} className="py-2 flex justify-between text-sm">
                <span>{a.profiles?.first_name} {a.profiles?.last_name}</span>
                <span className="text-gray-500">
                  {new Date(a.recorded_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                  {a.method !== 'qr_geolocation' && ' · manual'}
                </span>
              </li>
            ))}
            {attendance.length === 0 && <li className="py-3 text-sm text-gray-500">Aún no hay registros.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
