import Link from 'next/link';
import { CalendarDays, Plus, MapPin, Check } from 'lucide-react';
import { requireComunidad, firmarFotos } from '@/lib/comunidad';
import { ComunidadTabs } from '@/components/ComunidadTabs';
import { Vacio } from '@/components/ui/Vacio';
import { bloqueFecha, hora, type Evento } from '@/lib/eventos';

export const metadata = { title: 'Eventos' };

export default async function EventosPage(props: { searchParams: Promise<{ pasados?: string }> }) {
  const searchParams = await props.searchParams;
  const { supabase, tz } = await requireComunidad();
  const pasados = searchParams.pasados === '1';
  const [{ data, error }, { data: scopes }] = await Promise.all([
    supabase.rpc('list_events', { p_past: pasados, p_limit: 50 }),
    supabase.rpc('get_my_event_scopes'),
  ]);
  if (error) console.error('[eventos/list_events]', error.message);
  const eventos = (data as Evento[] | null) ?? [];
  const puedeCrear = Boolean(scopes?.general) || ((scopes?.ministries as unknown[]) ?? []).length > 0;
  const fotos = await firmarFotos(supabase, eventos.map((e) => e.image_path ?? ''));

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Comunidad</h1>
        {puedeCrear && (
          <Link href="/eventos/nuevo" className="btn-primary !py-2.5 inline-flex items-center gap-1.5 text-sm">
            <Plus className="w-4 h-4" aria-hidden /> Crear evento
          </Link>
        )}
      </div>
      <ComunidadTabs />
      <div className="flex gap-2 text-sm">
        <Link href="/eventos" className={`py-2 font-medium ${!pasados ? 'text-gray-900' : 'text-gray-500 underline'}`}>Próximos</Link>
        <span className="py-2 text-gray-300" aria-hidden>·</span>
        <Link href="/eventos?pasados=1" className={`py-2 font-medium ${pasados ? 'text-gray-900' : 'text-gray-500 underline'}`}>Pasados</Link>
      </div>

      {error && <p className="text-sm text-red-600">No pudimos cargar los eventos. Intenta de nuevo en un momento.</p>}
      {!error && eventos.length === 0 && (
        <Vacio Icon={CalendarDays} titulo={pasados ? 'Todavía no hay eventos pasados' : 'No hay eventos próximos'}
          texto={pasados ? undefined : 'Cuando la iglesia o tu ministerio publiquen uno, te avisamos aquí y en tu teléfono.'}
          accion={puedeCrear && !pasados ? { href: '/eventos/nuevo', label: 'Crear el primero' } : undefined} />
      )}

      <ul className="divide-y divide-gray-100">
        {eventos.map((e) => {
          const f = bloqueFecha(e.starts_at, tz);
          const foto = e.image_path ? fotos[e.image_path] : null;
          return (
            <li key={e.id}>
              <Link href={`/eventos/${e.id}`} className="flex gap-4 py-4 group">
                <div className={`w-14 shrink-0 rounded-xl text-center py-2 ${e.cancelled ? 'bg-gray-100 text-gray-500' : 'bg-brand-50 text-brand-700'}`}>
                  <p className="text-xs font-bold tracking-wide">{f.mes}</p>
                  <p className="text-2xl font-extrabold leading-none mt-0.5">{f.dia}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`font-bold leading-snug group-hover:underline ${e.cancelled ? 'line-through text-gray-500' : ''}`}>{e.title}</p>
                  <p className="text-sm text-gray-600 mt-0.5">
                    {e.cancelled ? <span className="text-red-700 font-medium">Cancelado</span> : hora(e.starts_at, tz)}
                    {e.ministry_name && <span> · {e.ministry_name}</span>}
                  </p>
                  {e.location && (
                    <p className="text-sm text-gray-500 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden /> <span className="truncate">{e.location}</span>
                    </p>
                  )}
                  {(e.going_count > 0 || e.i_am_going) && !e.cancelled && (
                    <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                      {e.i_am_going && <><Check className="w-3.5 h-3.5 text-green-700" aria-hidden /> <span className="text-green-700 font-medium">Vas</span> ·{' '}</>}
                      {e.going_count} {e.going_count === 1 ? 'persona va' : 'personas van'}
                    </p>
                  )}
                </div>
                {foto && <img src={foto} alt="" className="w-20 h-20 rounded-xl object-cover shrink-0" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
