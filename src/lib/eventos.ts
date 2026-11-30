// Utilidades puras de eventos: formato de fecha en la hora de la iglesia y el
// archivo .ics para «Añadir a mi calendario». Sin dependencias de servidor.
import { DEFAULT_CHURCH_TZ, validTz } from '@/lib/tz';

export type Evento = {
  id: string; title: string; starts_at: string; ends_at: string | null; location: string | null;
  image_path: string | null; ministry_id: string | null; ministry_name: string | null;
  cancelled: boolean; cancel_reason: string | null; going_count: number; i_am_going: boolean; can_manage: boolean;
  description?: string | null; created_by_name?: string | null;
  attendees?: { name: string; photo: string | null }[] | null;
};

/** "sáb 6 dic" */
export function diaCorto(iso: string, tz: string = DEFAULT_CHURCH_TZ): string {
  return new Intl.DateTimeFormat('es-US', { timeZone: validTz(tz), weekday: 'short', day: 'numeric', month: 'short' })
    .format(new Date(iso)).replace(/\./g, '');
}

/** "4:30 p. m." */
export function hora(iso: string, tz: string = DEFAULT_CHURCH_TZ): string {
  return new Intl.DateTimeFormat('es-US', { timeZone: validTz(tz), hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso));
}

/** "sábado, 6 de diciembre · 4:30 p. m. – 7:00 p. m." */
export function cuandoLargo(ev: Pick<Evento, 'starts_at' | 'ends_at'>, tz: string = DEFAULT_CHURCH_TZ): string {
  const dia = new Intl.DateTimeFormat('es-US', { timeZone: validTz(tz), weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date(ev.starts_at));
  return `${dia} · ${hora(ev.starts_at, tz)}${ev.ends_at ? ` – ${hora(ev.ends_at, tz)}` : ''}`;
}

/** Partes de la fecha para el bloque de calendario de la lista. */
export function bloqueFecha(iso: string, tz: string = DEFAULT_CHURCH_TZ): { mes: string; dia: string } {
  const z = validTz(tz);
  const d = new Date(iso);
  return {
    mes: new Intl.DateTimeFormat('es-US', { timeZone: z, month: 'short' }).format(d).replace(/\./g, '').toUpperCase(),
    dia: new Intl.DateTimeFormat('es-US', { timeZone: z, day: 'numeric' }).format(d),
  };
}

function icsFecha(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function icsTexto(t: string): string {
  return t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Las líneas de un .ics no pasan de 75 octetos: se doblan con un espacio. */
function doblar(linea: string): string {
  const out: string[] = [];
  let resto = linea;
  while (new TextEncoder().encode(resto).length > 75) {
    let corte = 74;
    while (new TextEncoder().encode(resto.slice(0, corte)).length > 74) corte--;
    out.push(resto.slice(0, corte));
    resto = ' ' + resto.slice(corte);
  }
  out.push(resto);
  return out.join('\r\n');
}

/** Archivo .ics (en UTC, así el teléfono lo pone a la hora correcta de donde esté). */
export function ics(ev: Pick<Evento, 'id' | 'title' | 'starts_at' | 'ends_at' | 'location' | 'description'>, url: string): string {
  const fin = ev.ends_at ?? new Date(new Date(ev.starts_at).getTime() + 2 * 3600 * 1000).toISOString();
  const lineas = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Proximo Paso//Eventos//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.id}@proximopasofl.com`,
    `DTSTAMP:${icsFecha(new Date().toISOString())}`,
    `DTSTART:${icsFecha(ev.starts_at)}`,
    `DTEND:${icsFecha(fin)}`,
    `SUMMARY:${icsTexto(ev.title)}`,
    ...(ev.location ? [`LOCATION:${icsTexto(ev.location)}`] : []),
    `DESCRIPTION:${icsTexto([ev.description ?? '', url].filter(Boolean).join('\n\n'))}`,
    `URL:${url}`,
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return lineas.map(doblar).join('\r\n') + '\r\n';
}
