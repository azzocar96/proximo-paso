import { getSettings } from '@/lib/settings';
import { todayInChurch, validTz } from '@/lib/tz';

/**
 * Lo que la pantalla del QR necesita saber de la configuración:
 * - cuántos minutos dura el código (ajuste "Cuánto dura el QR"; antes la
 *   pantalla mandaba siempre 30 y el ajuste no servía de nada);
 * - si la clase NO es hoy, un aviso ANTES de tocar el botón, porque la base
 *   solo abre el QR el día de la clase (ajuste `qr_solo_el_dia`).
 */
export async function qrExtras(sessionDate: string | null): Promise<{ ttlInicial: number; fechaAviso: string | null }> {
  const s = await getSettings(['default_token_ttl_min', 'church_timezone', 'qr_solo_el_dia']);
  const n = Number(s.default_token_ttl_min);
  const ttlInicial = Number.isFinite(n) && n >= 5 && n <= 180 ? Math.round(n) : 30;

  let fechaAviso: string | null = null;
  const soloElDia = s.qr_solo_el_dia !== false;
  if (soloElDia) {
    const hoy = todayInChurch(validTz(s.church_timezone));
    if (!sessionDate) {
      fechaAviso = 'Esta clase todavía no tiene fecha. Ponle fecha en el ciclo: el QR se abre solo el día de la clase.';
    } else if (sessionDate !== hoy) {
      const [y, m, d] = sessionDate.split('-').map(Number);
      const bonita = new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('es-US', {
        weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
      });
      fechaAviso = sessionDate < hoy
        ? `Esta clase fue el ${bonita}. El QR ya no se puede abrir: registra a quien faltó con "Asistencia" (a mano, con motivo).`
        : `Esta clase es el ${bonita}. El QR se abre ese mismo día.`;
    }
  }
  return { ttlInicial, fechaAviso };
}
