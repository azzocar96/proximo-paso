import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { VerifyForm } from './ui';

export const metadata = { title: 'Verificar certificado' };

// Crítica visual del 28-nov-2026: antes era una tarjeta flotando sin logo ni
// salida. Toda pantalla dice a dónde seguir, y quien llega aquí suele venir de
// fuera (un empleador, otra iglesia): necesita saber dónde está y qué buscar.
export default function VerificarIndexPage() {
  return (
    <main className="min-h-screen bg-white px-6 py-8">
      <div className="max-w-md mx-auto space-y-8">
        <Link href="/" aria-label="Ir al inicio de Próximo Paso">
          <img src="/logo.png" alt="Próximo Paso" className="h-8 w-auto" />
        </Link>
        <div className="space-y-3">
          <h1 className="text-2xl font-extrabold text-gray-900">Verificar un certificado</h1>
          <p className="text-gray-600">
            Escribe el código que aparece al pie del certificado, junto a «Verificación», o escanea su QR. Te
            diremos si es auténtico.
          </p>
        </div>
        <VerifyForm />
        <Link href="/" className="inline-flex items-center gap-1.5 py-2 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeft className="w-4 h-4" aria-hidden /> Volver al inicio
        </Link>
      </div>
    </main>
  );
}
