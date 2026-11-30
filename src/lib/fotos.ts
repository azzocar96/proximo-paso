'use client';
import { createClient } from '@/lib/supabase/client';

/**
 * Reduce una foto en el teléfono antes de subirla (máx. 1600 px por lado,
 * JPEG ~82 %): una foto de 6 MB de cámara queda en unos 300–600 KB. Así sube
 * rápido con datos móviles y no llena el almacenamiento gratuito.
 */
export async function reducirFoto(file: File, lado = 1600, calidad = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Ese archivo no es una foto.');
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions).catch(() => null);
  if (!bmp) throw new Error('No pudimos leer esa foto. Prueba con otra (JPG o PNG).');
  const k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Tu navegador no pudo preparar la foto.');
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', calidad));
  if (!blob) throw new Error('Tu navegador no pudo preparar la foto.');
  if (blob.size > 2 * 1024 * 1024) throw new Error('La foto sigue siendo muy pesada. Prueba con otra.');
  return blob;
}

/** Sube una foto ya reducida a «comunidad/<tu id>/<carpeta>/<uuid>.jpg» y devuelve la ruta. */
export async function subirFoto(file: File, carpeta: 'muro' | 'eventos'): Promise<string> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Tu sesión se cerró. Vuelve a entrar.');
  const blob = await reducirFoto(file);
  const ruta = `${user.id}/${carpeta}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from('comunidad').upload(ruta, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error('No se pudo subir la foto. Revisa tu conexión e inténtalo otra vez.');
  return ruta;
}
