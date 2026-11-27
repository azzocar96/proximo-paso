import { z } from 'zod';

/**
 * La forma que tiene que tener cada ajuste de app_settings.
 *
 * Configuración era un editor de JSON a mano: un corchete mal puesto en `brand`
 * o en `program_schedule` se guardaba igual y podía romper la portada. Aquí se
 * define la forma de cada clave, para que el formulario muestre campos normales
 * y el servidor rechace lo que no encaje.
 */
const texto = (max = 300) => z.string().trim().max(max);
const url = z.string().trim().max(500).refine((v) => v === '' || /^https?:\/\/\S+$/.test(v), 'Tiene que empezar por https://');
const color = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Usa un color como #FE4703');

export const SETTING_SCHEMAS: Record<string, z.ZodTypeAny> = {
  church_name: texto(120).min(2, 'Escribe el nombre de la iglesia'),
  church_address: texto(240),
  church_contact: z.object({
    phone: texto(40),
    email: z.string().trim().max(160).refine((v) => v === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'Ese correo no parece válido'),
  }),
  church_timezone: z.string().refine((tz) => {
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
  }, 'Zona horaria no válida'),
  course_name: texto(120).min(2, 'Escribe el nombre del curso'),
  brand: z.object({ primary: color, accent: color, logo_url: texto(300) }),
  step_names: z.array(texto(80).min(1, 'Cada paso necesita un nombre')).length(4, 'Son exactamente 4 pasos'),
  program_objectives: texto(3000),
  program_schedule: z.object({
    location_name: texto(160), time: texto(40), when: texto(160),
    duration_min: z.coerce.number().int().min(1).max(600),
    frequency: texto(80), cadence: texto(160),
    months_excluded: z.array(texto(30)).max(12),
  }),
  privacy_policy: z.string().max(40000),
  capability_notes: z.object({ email_outbound: texto(1000) }),
  certificate_auto_approve: z.boolean(),
  certificate_signatures: z.array(z.object({
    name: texto(120).min(2, 'Falta el nombre de quien firma'), title: texto(120),
    image_url: z.string().max(500).optional().nullable(),
  })).max(4, 'Máximo 4 firmas'),
  allow_minors: z.boolean(),
  min_age_without_guardian: z.coerce.number().int().min(0).max(25),
  qr_solo_el_dia: z.boolean(),
  default_token_ttl_min: z.coerce.number().int().min(5).max(180),
  default_attendance_window_min: z.coerce.number().int().min(5).max(600),
  assessment_mode: z.enum(['internal_test', 'external_url']),
  assessment_external_url: url,
  email_outbound_ready: z.boolean(),
  class_location: z.object({
    name: texto(160), address: texto(240),
    latitude: z.coerce.number().min(-90, 'Latitud no válida').max(90, 'Latitud no válida'),
    longitude: z.coerce.number().min(-180, 'Longitud no válida').max(180, 'Longitud no válida'),
    radius_m: z.coerce.number().int().min(30, 'El radio mínimo es 30 metros').max(2000),
  }),
  site_url: url.refine((v) => v !== '' && !v.endsWith('/'), 'Escribe la dirección completa, sin barra al final'),
};

/** Devuelve el valor limpio, o un mensaje de error en español. */
export function validarAjuste(key: string, value: unknown): { ok: true; value: unknown } | { ok: false; error: string } {
  const schema = SETTING_SCHEMAS[key];
  if (!schema) return { ok: true, value };
  const r = schema.safeParse(value);
  if (r.success) return { ok: true, value: r.data };
  const e = r.error.errors[0];
  return { ok: false, error: e?.message && !/^(Required|Expected|Invalid)/.test(e.message) ? e.message : 'Revisa ese valor: no tiene el formato esperado.' };
}
