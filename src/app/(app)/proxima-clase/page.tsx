import { redirect } from 'next/navigation';

// "Próxima clase" se fusionó en Inicio (26-nov-2026): decía lo mismo que la
// tarjeta de Inicio en otra pantalla. La ruta se conserva para enlaces viejos.
export default function ProximaClasePage() {
  redirect('/inicio');
}
