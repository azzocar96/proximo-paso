/**
 * Correos mal escritos al registrarse.
 *
 * El 15-nov-2026 una persona creó una segunda cuenta con "@hotmail.coom" sin
 * darse cuenta: como aquí no hay correo de verificación, nada lo delata y la
 * cuenta queda viva con un correo que no existe. Esto detecta los errores de
 * dedo más comunes y propone la corrección.
 *
 * Dos niveles:
 *  - `imposible`: la terminación no existe (.coom, .con…). Nunca es un correo real.
 *  - sugerencia: el dominio se parece mucho a uno conocido (gmial.com). Podría
 *    ser real, así que solo se pregunta.
 */
const DOMINIOS: Record<string, string> = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com',
  'gmail.co': 'gmail.com', 'gmaill.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmil.com': 'gmail.com',
  'gemail.com': 'gmail.com', 'gimail.com': 'gmail.com', 'gmail.es': 'gmail.com', 'gmail.cm': 'gmail.com',
  'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hotmil.com': 'hotmail.com',
  'hotamil.com': 'hotmail.com', 'hotmaill.com': 'hotmail.com', 'homail.com': 'hotmail.com', 'hotmail.co': 'hotmail.com',
  'hormail.com': 'hotmail.com', 'hotnail.com': 'hotmail.com',
  'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'yhoo.com': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'yaoo.com': 'yahoo.com',
  'outlok.com': 'outlook.com', 'outloo.com': 'outlook.com', 'outlook.co': 'outlook.com', 'oulook.com': 'outlook.com', 'outllok.com': 'outlook.com',
  'iclod.com': 'icloud.com', 'icloud.co': 'icloud.com', 'icoud.com': 'icloud.com', 'iclould.com': 'icloud.com',
  'live.co': 'live.com',
};
// Terminaciones que no existen → casi siempre quisieron escribir ".com".
const TLD_MALOS = ['coom', 'comm', 'con', 'cmo', 'ocm', 'vom', 'xom', 'cpm', 'om', 'c0m', 'comn', 'cim', 'copm'];

export type RevisionCorreo = { sugerencia: string | null; imposible: boolean };

export function revisarCorreo(raw: string): RevisionCorreo {
  const email = (raw ?? '').trim().toLowerCase();
  const at = email.lastIndexOf('@');
  if (at <= 0 || at === email.length - 1) return { sugerencia: null, imposible: false };
  const local = email.slice(0, at);
  let dominio = email.slice(at + 1);
  let imposible = false;

  const punto = dominio.lastIndexOf('.');
  if (punto > 0) {
    const tld = dominio.slice(punto + 1);
    if (TLD_MALOS.includes(tld)) {
      imposible = true;
      dominio = dominio.slice(0, punto) + '.com';
    }
  }
  if (DOMINIOS[dominio]) dominio = DOMINIOS[dominio];

  const corregido = `${local}@${dominio}`;
  return { sugerencia: corregido !== email ? corregido : null, imposible };
}
