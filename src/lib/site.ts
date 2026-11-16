/**
 * La dirección pública de la app, en UN solo sitio.
 *
 * Antes cada archivo tenía su propia reserva (unas a Netlify, otras a
 * localhost, otras vacías): si la variable faltaba, el PDF del certificado
 * salía con un QR a localhost y nadie se enteraba. Para mudar la app a su
 * dominio propio se cambia NEXT_PUBLIC_SITE_URL en Netlify (y se vuelve a
 * desplegar) y el ajuste `site_url` en la base; el código no se toca.
 */
const RESERVA = 'https://proximo-paso.netlify.app';

export function siteUrl(): string {
  const v = (process.env.NEXT_PUBLIC_SITE_URL ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\//.test(v) ? v : RESERVA;
}
