import { createClient } from '@/lib/supabase/server';
import { fmtDate } from '@/lib/utils';
import Link from 'next/link';
import { XCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import { vigilar } from '@/lib/supabase/vigilar';

export const metadata = { title: 'Verificación de certificado' };
export const dynamic = 'force-dynamic';

export default async function VerificarPage(props: { params: Promise<{ codigo: string }> }) {
  const params = await props.params;
  const supabase = createClient();
  const { data, error } = await vigilar('app/verificar/[codigo]/verify_certificate', supabase.rpc('verify_certificate', { p_code: params.codigo }));
  // Un fallo de conexión no es 'no encontrado': no se afirma nada falso de un certificado real.
  if (error) return (
    <main className="min-h-screen flex items-center justify-center px-4 bg-gray-50">
      <div className="card w-full max-w-md text-center space-y-4">
        <AlertTriangle className="w-14 h-14 text-amber-500 mx-auto" aria-hidden />
        <h1 className="text-xl font-bold">No pudimos comprobarlo ahora</h1>
        <p className="text-sm text-gray-600">Intenta de nuevo en un minuto.</p>
        <Link href={`/verificar/${params.codigo}`} className="btn-primary w-full">Intentar de nuevo</Link>
      </div>
    </main>
  );
  const r = data as { found: boolean; name?: string; course?: string; date?: string; valid?: boolean } | null;
  return (
    <main className="min-h-screen flex items-center justify-center px-4 bg-gray-50">
      <div className="card w-full max-w-md text-center space-y-4">
        {!r?.found ? (
          <>
            <XCircle className="w-14 h-14 text-red-500 mx-auto" aria-hidden />
            <h1 className="text-xl font-bold">Certificado no encontrado</h1>
            <p className="text-sm text-gray-600">El código no corresponde a ningún certificado emitido.</p>
          </>
        ) : r.valid ? (
          <>
            <CheckCircle2 className="w-14 h-14 text-green-600 mx-auto" aria-hidden />
            <h1 className="text-xl font-bold text-green-700">Certificado válido</h1>
            <p className="font-semibold text-lg">{r.name}</p>
            <p className="text-gray-600">{r.course}</p>
            {r.date && <p className="text-sm text-gray-500">{fmtDate(r.date)}</p>}
          </>
        ) : (
          <>
            <AlertTriangle className="w-14 h-14 text-amber-500 mx-auto" aria-hidden />
            <h1 className="text-xl font-bold text-red-700">Certificado revocado</h1>
            <p className="font-semibold">{r.name}</p>
            <p className="text-gray-600">{r.course}</p>
          </>
        )}
        <Link href="/verificar" className="text-sm text-brand-700 underline">Verificar otro código</Link>
      </div>
    </main>
  );
}
