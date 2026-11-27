import { redirect } from 'next/navigation';

// Los anuncios se ven en "Avisos" (26-nov-2026). La ruta se conserva para
// enlaces y notificaciones viejas.
export default function AnunciosPage() {
  redirect('/notificaciones#anuncios');
}
