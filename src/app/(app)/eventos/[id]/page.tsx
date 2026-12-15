import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CalendarDays, MapPin, CalendarPlus, Pencil, Users } from 'lucide-react';
import { requireComunidad, firmarFotos } from '@/lib/comunidad';
import { cuandoLargo, type Evento } from '@/lib/eventos';
import { Avatar, iniciales } from '@/components/ui/Avatar';
import { BotonVoy, CancelarEvento } from './ui';

export const metadata = { title: 'Evento' };

export default async function EventoPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { supabase, tz } = await requireComunidad();
  const { data, error } = await supabase.rpc('get_event', { p_id: params.id });
  if (error || !data) {
    if (error) console.error('[eventos/get_event]', error.message);
    notFound();
  }
  const e = data as Evento;
  const fotos = e.image_path ? await firmarFotos(supabase, [e.image_path]) : {};
  const foto = e.image_path ? fotos[e.image_path] : null;
  const yaPaso = new Date(e.ends_at ?? new Date(new Date(e.starts_at).getTime() + 3 * 3600e3).toISOString()) < new Date();

  return (
    <article className="space-y-5">
      <Link href="/eventos" className="inline-flex items-center gap-1.5 py-2 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeft className="w-4 h-4" aria-hidden /> Eventos
      </Link>
      {foto && <img src={foto} alt="" className="w-full max-h-72 object-cover rounded-2xl" />}

      <header className="space-y-2">
        {e.ministry_name && <p className="text-sm font-medium text-brand-700">{e.ministry_name}</p>}
        <h1 className={`text-2xl font-extrabold leading-tight ${e.cancelled ? 'line-through text-gray-500' : ''}`}>{e.title}</h1>
        <p className="flex items-start gap-2 text-gray-700">
          <CalendarDays className="w-4 h-4 mt-1 shrink-0 text-gray-500" aria-hidden />
          <span className="first-letter:uppercase">{cuandoLargo(e, tz)}</span>
        </p>
        {e.location && (
          <p className="flex items-start gap-2 text-gray-700">
            <MapPin className="w-4 h-4 mt-1 shrink-0 text-gray-500" aria-hidden /> {e.location}
          </p>
        )}
      </header>

      {e.cancelled ? (
        <div role="status" className="rounded-xl bg-red-50 text-red-800 px-4 py-3 text-sm">
          <p className="font-semibold">Este evento se canceló.</p>
          {e.cancel_reason && <p className="mt-0.5">{e.cancel_reason}</p>}
        </div>
      ) : yaPaso ? (
        <p className="text-sm text-gray-500">Este evento ya pasó.</p>
      ) : (
        <div className="space-y-3">
          <BotonVoy id={e.id} voyInicial={e.i_am_going} cuantosInicial={e.going_count} />
          <a href={`/eventos/${e.id}/calendario`} className="btn-secondary w-full inline-flex items-center justify-center gap-2">
            <CalendarPlus className="w-4 h-4" aria-hidden /> Añadir a mi calendario
          </a>
        </div>
      )}

      {e.description && <p className="whitespace-pre-line leading-relaxed text-gray-800 max-w-prose">{e.description}</p>}
      {e.created_by_name && <p className="text-sm text-gray-500">Lo publicó {e.created_by_name}.</p>}

      {e.can_manage && (
        <section className="border-t border-gray-200 pt-5 space-y-4">
          <h2 className="font-bold inline-flex items-center gap-2"><Users className="w-4 h-4 text-gray-500" aria-hidden /> Quiénes van ({e.going_count})</h2>
          {(e.attendees ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">Todavía nadie marcó «Voy».</p>
          ) : (
            <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
              {(e.attendees ?? []).map((a, i) => (
                <li key={i} className="flex items-center gap-2.5 text-sm">
                  <Avatar foto={a.photo} texto={iniciales(a.name.split(' ')[0], a.name.split(' ').slice(-1)[0])} size="sm" />
                  {a.name}
                </li>
              ))}
            </ul>
          )}
          {!e.cancelled && !yaPaso && (
            <div className="flex flex-wrap gap-3 pt-2">
              <Link href={`/eventos/${e.id}/editar`} className="btn-secondary inline-flex items-center gap-2">
                <Pencil className="w-4 h-4" aria-hidden /> Editar
              </Link>
              <CancelarEvento id={e.id} />
            </div>
          )}
        </section>
      )}
    </article>
  );
}
