/**
 * Horas de la iglesia ↔ UTC.
 *
 * Un <input type="datetime-local"> manda "2026-11-08T23:59" SIN zona. El
 * servidor (Netlify) y la base trabajan en UTC, así que guardarlo tal cual lo
 * convertía en 23:59 UTC = 18:59 en Orlando: las inscripciones cerraban 5 horas
 * antes de lo que el administrador escribió. Y al volver a abrir el formulario,
 * se mostraba la hora en UTC, no la de la iglesia.
 *
 * Aquí la hora escrita se interpreta en la zona de la iglesia
 * (app_settings.church_timezone) y se convierte a un instante UTC real; y al
 * revés para mostrarla. Sin librerías: Intl ya conoce el horario de verano.
 */
export const DEFAULT_CHURCH_TZ = 'America/New_York';

/** Zona válida o la de reserva (un valor raro en app_settings no puede tumbar la página). */
export function validTz(tz: unknown): string {
  if (typeof tz !== 'string' || !tz) return DEFAULT_CHURCH_TZ;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_CHURCH_TZ;
  }
}

type Parts = { y: number; mo: number; d: number; h: number; mi: number; s: number };

function partsInTz(epochMs: number, tz: string): Parts {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p: Record<string, number> = {};
  for (const { type, value } of f.formatToParts(new Date(epochMs))) {
    if (type !== 'literal') p[type] = Number(value);
  }
  return { y: p.year, mo: p.month, d: p.day, h: p.hour === 24 ? 0 : p.hour, mi: p.minute, s: p.second };
}

/** Diferencia (ms) entre la hora de pared en `tz` y UTC en ese instante. */
function offsetMs(epochMs: number, tz: string): number {
  const p = partsInTz(epochMs, tz);
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(epochMs / 1000) * 1000;
}

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * "2026-11-08T23:59" (hora de la iglesia) → ISO UTC "2026-11-09T04:59:00.000Z".
 * Devuelve null si el texto está vacío o no es una fecha-hora local válida.
 */
export function churchLocalToUtcISO(local: string | null | undefined, tz: string = DEFAULT_CHURCH_TZ): string | null {
  if (!local) return null;
  const m = LOCAL_RE.exec(local.trim());
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '0'].map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, s);
  if (Number.isNaN(asUtc)) return null;
  const zone = validTz(tz);
  // Dos pasadas: la primera estima, la segunda corrige si el instante cae al
  // otro lado de un cambio de horario (marzo/noviembre).
  let guess = asUtc - offsetMs(asUtc, zone);
  guess = asUtc - offsetMs(guess, zone);
  return new Date(guess).toISOString();
}

/**
 * Instante (ISO con zona, como lo devuelve Supabase) → "YYYY-MM-DDTHH:mm" en la
 * hora de la iglesia, listo para el defaultValue de un datetime-local.
 */
export function utcToChurchLocal(iso: string | null | undefined, tz: string = DEFAULT_CHURCH_TZ): string {
  if (!iso) return '';
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '';
  const p = partsInTz(ms, validTz(tz));
  const z = (n: number) => String(n).padStart(2, '0');
  return `${p.y}-${z(p.mo)}-${z(p.d)}T${z(p.h)}:${z(p.mi)}`;
}

/** La fecha de HOY en la iglesia ("YYYY-MM-DD"). El servidor vive en UTC: desde las 7 PM de Orlando, `new Date().toISOString()` ya dice mañana. */
export function todayInChurch(tz: string = DEFAULT_CHURCH_TZ): string {
  return utcToChurchLocal(new Date().toISOString(), tz).slice(0, 10);
}
