/**
 * Convierte el mensaje de un error de Supabase en algo que una persona entienda.
 *
 * Las funciones de la base lanzan mensajes en español pensados para personas
 * ("la persona no está inscrita en este ciclo"), pero en minúscula y a veces
 * con jerga; y cuando falla otra cosa, PostgREST responde en inglés técnico
 * ("permission denied for table…", "duplicate key value violates…"). Lo primero
 * se pule; lo segundo nunca se enseña.
 */
const TECNICO = /permission denied|violates|duplicate key|relation |column |function |syntax|JWT|PGRST|schema cache|null value|invalid input|foreign key|timeout|fetch failed|network/i;

const FRASES: [RegExp, string][] = [
  [/^no autorizado$|no est[aá]s? autorizad/i, 'No tienes permiso para hacer esto.'],
  [/solo el administrador o el pastor/i, 'Solo un administrador o el pastor pueden hacer esto.'],
  [/no est[aá] inscrit/i, 'Esa persona no está inscrita en este ciclo.'],
  [/sesi[oó]n no encontrada/i, 'No encontramos esa clase. Recarga la página.'],
  [/motivo es obligatorio/i, 'Escribe un motivo de al menos 5 letras.'],
  [/intento no encontrado/i, 'No encontramos tu test. Recarga la página e intenta de nuevo.'],
];

export function decirError(mensaje: string | null | undefined, porDefecto = 'No pudimos completar la acción. Intenta de nuevo en un momento.'): string {
  const t = (mensaje ?? '').trim();
  if (!t) return porDefecto;
  for (const [re, frase] of FRASES) if (re.test(t)) return frase;
  if (TECNICO.test(t)) { console.error('[error técnico ocultado]', t); return porDefecto; }
  const limpio = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?…]$/.test(limpio) ? limpio : limpio + '.';
}
