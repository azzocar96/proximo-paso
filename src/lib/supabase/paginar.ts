/**
 * Trae TODAS las filas de una consulta, de 1000 en 1000.
 *
 * PostgREST corta cada respuesta en 1000 filas sin avisar: un reporte de
 * asistencia de varios ciclos salía incompleto y nadie lo notaba. La consulta
 * se pasa como fábrica (un constructor de Supabase solo se puede usar una vez)
 * y TIENE que traer un orden estable, o las páginas se pisan.
 */
type Pagina<T> = { data: T[] | null; error: { message: string } | null };
type ConRango<T> = { range: (desde: number, hasta: number) => PromiseLike<Pagina<T>> };

export async function todasLasFilas<T = any>(etiqueta: string, fabricar: () => ConRango<T>, tope = 50000): Promise<T[]> {
  const TAM = 1000;
  const out: T[] = [];
  for (let desde = 0; desde < tope; desde += TAM) {
    const { data, error } = await fabricar().range(desde, desde + TAM - 1);
    if (error) { console.error(`[${etiqueta}]`, error.message); throw new Error('No pudimos armar el reporte completo. Intenta de nuevo.'); }
    out.push(...(data ?? []));
    if ((data ?? []).length < TAM) break;
  }
  return out;
}
