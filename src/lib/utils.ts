import { DEFAULT_CHURCH_TZ, validTz } from '@/lib/tz';

/**
 * Fecha larga en español. Una fecha pura ("2026-11-15") se muestra tal cual,
 * en cualquier zona. Un instante ("2026-11-09 04:59:00+00") se muestra en la
 * zona de la iglesia: antes salía en UTC (la del servidor) y un cierre de
 * inscripciones del 8-nov a las 23:59 de Orlando se leía "9 de noviembre".
 */
export function fmtDate(d?: string | null, tz: string = DEFAULT_CHURCH_TZ): string {
  if (!d) return '—';
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(d);
  const date = new Date(soloFecha ? d + 'T12:00:00Z' : d);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('es-ES', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    timeZone: soloFecha ? 'UTC' : validTz(tz),
  });
}
export function fmtTime(t?: string | null): string {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}
export function csvEscape(v: unknown): string {
  let s = v == null ? '' : String(v);
  // Texto que empieza por = + - @ se ejecuta como fórmula al abrir el archivo
  // en Excel (un comentario malicioso bastaría). Un apóstrofo delante lo anula.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
export function toCsv(rows: Record<string, unknown>[], headers: string[]): string {
  const head = headers.map(csvEscape).join(',');
  const body = rows.map((r) => headers.map((h) => csvEscape(r[h])).join(',')).join('\n');
  return '﻿' + head + '\n' + body;
}
export const ENROLLMENT_LABEL: Record<string, string> = {
  registered: 'Registrado', enrolled: 'Inscrito', in_progress: 'En progreso',
  requirements_pending: 'Requisitos pendientes', completed: 'Completado',
  certified: 'Certificado', withdrawn: 'Retirado', cancelled: 'Cancelado',
};
export const CERT_LABEL: Record<string, string> = {
  eligible: 'Elegible', pending_approval: 'Pendiente de aprobación', issued: 'Emitido',
  physical_pending: 'Físico pendiente', ready_for_pickup: 'Listo para retirar',
  delivered: 'Entregado', revoked: 'Revocado',
};
export const MINISTRY_ASSIGN_LABEL: Record<string, string> = {
  suggested: 'Sugerido', interested: 'Interesado', pending_contact: 'Por contactar',
  contacted: 'Contactado', interview_scheduled: 'Entrevista agendada', assigned: 'Asignado',
  active: 'Activo', inactive: 'Inactivo', declined: 'Declinado',
};
export const MEMBER_REQUEST_KIND_LABEL: Record<string, string> = {
  join: 'Ingreso a ministerio', leave: 'Baja de ministerio',
  switch: 'Cambio de ministerio', role_change: 'Cambio de rol',
  director: 'Dirigir un ministerio',
};
export const CYCLE_LABEL: Record<string, string> = {
  draft: 'Borrador', registration_open: 'Inscripciones abiertas', active: 'Activo',
  completed: 'Completado', cancelled: 'Cancelado', archived: 'Archivado',
};
export function calcAge(birthDate?: string | null): number | null {
  if (!birthDate) return null;
  const b = new Date(birthDate.includes('T') ? birthDate : birthDate + 'T12:00:00');
  if (Number.isNaN(b.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return age;
}
export const EDUCATION_LEVEL_LABEL: Record<string, string> = {
  primary: 'Primaria', secondary: 'Secundaria', university: 'Universitaria',
};
export const CHURCH_ATTENDANCE_LABEL: Record<string, string> = {
  lt_1y: 'Menos de 1 año', '1_3y': '1 a 3 años', '3_4y': '3 a 4 años', '4y_plus': '4+ años',
};

/** "hace 5 min", "ayer", "12 de marzo" — para listas que se leen de un vistazo. */
export function haceCuanto(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'ahora';
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  if (diff < 172800) return 'ayer';
  if (diff < 7 * 86400) return `hace ${Math.floor(diff / 86400)} días`;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}
