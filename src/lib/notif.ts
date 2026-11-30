// Categorías de avisos para el teléfono. La base guarda solo las que la persona
// silenció (set_notification_prefs); la campana de la app las muestra todas.
// La función de borde `send-push` repite este mapa: si cambias uno, cambia el otro.
export const CATEGORIAS = [
  { key: 'curso', titulo: 'Mi curso', ayuda: 'Inscripción, asistencia, certificado y tu representante.' },
  { key: 'mensajes', titulo: 'Mensajes', ayuda: 'Cuando la iglesia, tu ministerio o un orador te responde.' },
  { key: 'avisos', titulo: 'Avisos de la iglesia', ayuda: 'Anuncios y boletines.' },
  { key: 'eventos', titulo: 'Eventos', ayuda: 'Eventos nuevos, cambios de hora o lugar y cancelaciones.' },
  { key: 'comunidad', titulo: 'Muro', ayuda: 'Publicaciones nuevas y comentarios a lo que escribiste.' },
  { key: 'ministerios', titulo: 'Ministerios y solicitudes', ayuda: 'Respuestas a tus solicitudes y cambios de rol.' },
] as const;

export type Categoria = (typeof CATEGORIAS)[number]['key'];

export function categoriaDe(kind: string): Categoria {
  if (kind === 'message') return 'mensajes';
  if (kind === 'announcement') return 'avisos';
  if (kind.startsWith('event')) return 'eventos';
  if (kind === 'post' || kind === 'comment') return 'comunidad';
  if (kind === 'ministry' || kind.startsWith('request') || kind === 'role' || kind === 'speaker') return 'ministerios';
  return 'curso';
}
