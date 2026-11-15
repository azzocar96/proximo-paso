/**
 * Destino seguro después de entrar o registrarse.
 *
 * Quien escanea el QR sin sesión llega a /login?next=/a/<token>. Si el login
 * ignora ese `next`, la persona pierde el token y no puede marcar asistencia.
 * Pero un `next` sin filtrar es un redirect abierto: /login?next=//sitio-falso.com
 * mandaría a alguien, con la confianza de nuestra pantalla de login, a otra web.
 *
 * Solo se acepta una ruta interna: empieza con "/" y NO con "//" ni "/\"
 * (los navegadores tratan "/\sitio.com" como "//sitio.com"). Sin caracteres de
 * control ni espacios, que algunos navegadores recortan y convierten una ruta
 * inocente en una dirección externa. Cualquier otra cosa → el destino por defecto.
 */
export const DEFAULT_AFTER_LOGIN = '/inicio';

// Pantallas a las que no tiene sentido volver después de entrar: devolver ahí a
// alguien con sesión lo deja dando vueltas. (/restablecer NO va aquí: el enlace
// de recuperar contraseña llega por /auth/callback?next=/restablecer.)
const NO_RETURN = ['/login', '/registro'];

export function safeNext(raw: unknown, fallback: string = DEFAULT_AFTER_LOGIN): string {
  if (typeof raw !== 'string') return fallback;
  // Sin trim a propósito: un `next` legítimo nunca trae espacios ni saltos.
  const v = raw;
  if (v.length === 0 || v.length > 512) return fallback;
  if (!v.startsWith('/')) return fallback;
  if (v.startsWith('//') || v.startsWith('/\\')) return fallback;
  // Controles, espacios y barras invertidas en cualquier parte: fuera.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\s\\]/.test(v)) return fallback;
  const path = v.split(/[?#]/)[0];
  if (NO_RETURN.includes(path)) return fallback;
  return v;
}
