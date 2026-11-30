import { redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { validTz } from '@/lib/tz';

/**
 * Puerta de la Comunidad (decisión de Jesús, 29-nov-2026): quien todavía hace
 * el curso no la ve hasta terminar. El criterio vive en la base (fn_my_nav).
 */
export async function requireComunidad() {
  const { supabase, user } = await requireUser();
  const [{ data: nav, error }, s] = await Promise.all([supabase.rpc('fn_my_nav'), getSettings(['church_timezone'])]);
  if (error) console.error('[comunidad/fn_my_nav]', error.message);
  if (!error && nav?.can_community !== true) redirect('/inicio?comunidad=0');
  return { supabase, user, tz: validTz(s.church_timezone), nav: nav as Record<string, unknown> | null };
}

/** Enlaces firmados (1 hora) para fotos del bucket privado «comunidad». */
export async function firmarFotos(supabase: SupabaseClient, rutas: string[]): Promise<Record<string, string>> {
  const unicas = Array.from(new Set(rutas.filter(Boolean)));
  if (!unicas.length) return {};
  const { data, error } = await supabase.storage.from('comunidad').createSignedUrls(unicas, 3600);
  if (error) console.error('[comunidad/firmar]', error.message);
  const out: Record<string, string> = {};
  for (const r of data ?? []) if (r.path && r.signedUrl) out[r.path] = r.signedUrl;
  return out;
}

/** Le pone `url` a cada foto de una lista de publicaciones del muro. */
export async function postsConFotos<T extends { images?: { path: string; alt?: string }[] }>(supabase: SupabaseClient, posts: T[]) {
  const urls = await firmarFotos(supabase, posts.flatMap((p) => (p.images ?? []).map((i) => i.path)));
  return posts.map((p) => ({ ...p, images: (p.images ?? []).map((i) => ({ ...i, url: urls[i.path] ?? null })) }));
}
