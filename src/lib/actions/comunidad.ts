'use server';
// Comunidad de miembros (migración 045). La autorización real vive en las RPCs
// security definer; aquí solo se traducen formularios y errores.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { decirError } from '@/lib/errores';
import { churchLocalToUtcISO, validTz } from '@/lib/tz';
import { getSettings } from '@/lib/settings';
import type { FormState } from '@/lib/actions/auth';

const RUTA_EVENTO = /^[0-9a-f-]{36}\/eventos\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/;

export async function guardarEvento(_: FormState, fd: FormData): Promise<FormState> {
  const supabase = createClient();
  const tz = validTz((await getSettings(['church_timezone'])).church_timezone);
  const id = String(fd.get('id') ?? '') || null;
  const inicio = churchLocalToUtcISO(String(fd.get('starts_at') ?? ''), tz);
  const fin = churchLocalToUtcISO(String(fd.get('ends_at') ?? ''), tz);
  const foto = String(fd.get('image_path') ?? '') || null;
  if (!inicio) return { error: 'Elige la fecha y la hora del evento.' };
  if (foto && !RUTA_EVENTO.test(foto)) return { error: 'La foto no es válida. Vuelve a subirla.' };
  const ministerio = String(fd.get('ministry_id') ?? '');
  const { data, error } = await supabase.rpc('save_event', {
    p_id: id,
    p_title: String(fd.get('title') ?? ''),
    p_description: String(fd.get('description') ?? ''),
    p_starts_at: inicio,
    p_ends_at: fin,
    p_location: String(fd.get('location') ?? ''),
    p_ministry: ministerio && ministerio !== 'general' ? ministerio : null,
    p_image_path: foto,
  });
  if (error) return { error: decirError(error.message) };
  revalidatePath('/eventos');
  redirect(`/eventos/${data}`);
}

export async function cancelarEvento(id: string, motivo: string): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('cancel_event', { p_id: id, p_reason: motivo });
  if (error) return { error: decirError(error.message) };
  revalidatePath('/eventos');
  revalidatePath(`/eventos/${id}`);
  return { success: 'Evento cancelado. Avisamos a quienes iban.' };
}

export async function marcarVoy(id: string, voy: boolean): Promise<{ error?: string; going_count?: number; i_am_going?: boolean }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc('rsvp_event', { p_id: id, p_going: voy });
  if (error) return { error: decirError(error.message) };
  return data as { going_count: number; i_am_going: boolean };
}

// ---------- notificaciones en el teléfono ----------
export async function guardarSuscripcion(sub: { endpoint: string; p256dh: string; auth: string }, ua: string): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: sub.endpoint, p_p256dh: sub.p256dh, p_auth: sub.auth, p_user_agent: ua.slice(0, 300),
  });
  if (error) return { error: decirError(error.message) };
  return { success: 'ok' };
}

export async function quitarSuscripcion(endpoint: string): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('remove_push_subscription', { p_endpoint: endpoint });
  if (error) return { error: decirError(error.message) };
  return { success: 'ok' };
}

export async function guardarPreferencias(silenciadas: string[]): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('set_notification_prefs', { p_muted: silenciadas });
  if (error) return { error: decirError(error.message) };
  return { success: 'Guardado.' };
}
