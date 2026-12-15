import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { ics, type Evento } from '@/lib/eventos';
import { siteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

// «Añadir a mi calendario»: un .ics que el teléfono abre con su app de calendario.
export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL('/login', siteUrl()));
  const { data, error } = await supabase.rpc('get_event', { p_id: params.id });
  if (error || !data) return new NextResponse('Este evento no existe o no es para ti.', { status: 404 });
  const e = data as Evento;
  const cuerpo = ics(e, `${siteUrl()}/eventos/${e.id}`);
  return new NextResponse(cuerpo, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="evento-${e.id.slice(0, 8)}.ics"`,
      'Cache-Control': 'no-store',
    },
  });
}
