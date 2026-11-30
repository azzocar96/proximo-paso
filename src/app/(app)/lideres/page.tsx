import Link from 'next/link';
import { Users, MessageSquare } from 'lucide-react';
import { requireComunidad } from '@/lib/comunidad';
import { ComunidadTabs } from '@/components/ComunidadTabs';
import { Avatar, iniciales } from '@/components/ui/Avatar';
import { Vacio } from '@/components/ui/Vacio';

export const metadata = { title: 'Líderes' };

type Lider = { id: string; name: string; photo: string | null; roles: { label: string; ministry_id: string | null }[]; orden: number };

const GRUPOS = [
  { hasta: 2, titulo: 'Equipo pastoral' },
  { hasta: 3, titulo: 'Directores de ministerio' },
  { hasta: 4, titulo: 'Oradores del curso' },
  { hasta: 5, titulo: 'Servidores' },
];

export default async function LideresPage() {
  const { supabase, user } = await requireComunidad();
  const [{ data, error }, { data: mios }] = await Promise.all([
    supabase.rpc('list_leaders'),
    supabase.from('ministry_assignments').select('ministry_id').eq('user_id', user.id).in('status', ['assigned', 'active']),
  ]);
  if (error) console.error('[lideres/list_leaders]', error.message);
  const lideres = (data as Lider[] | null) ?? [];
  const misMinisterios = new Set((mios ?? []).map((m: { ministry_id: string }) => m.ministry_id));
  let desde = 0;
  const grupos = GRUPOS.map((g) => {
    const items = lideres.filter((l) => l.orden > desde && l.orden <= g.hasta);
    desde = g.hasta;
    return { ...g, items };
  }).filter((g) => g.items.length);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Comunidad</h1>
      <ComunidadTabs />
      <p className="text-sm text-gray-600">Quién sirve en la iglesia. Para escribirles, usa Mensajes: llega a la iglesia o a tu ministerio.</p>
      {error && <p className="text-sm text-red-600">No pudimos cargar la lista. Intenta de nuevo en un momento.</p>}
      {!error && lideres.length === 0 && <Vacio Icon={Users} titulo="Todavía no hay líderes en la lista" />}
      {grupos.map((g) => (
        <section key={g.titulo} className="pt-2">
          <h2 className="text-sm font-semibold text-gray-500 mb-1">{g.titulo}</h2>
          <ul className="divide-y divide-gray-100">
            {g.items.map((l) => {
              const ministerioMio = l.roles.find((r) => r.ministry_id && misMinisterios.has(r.ministry_id))?.ministry_id;
              const [nombre, ...resto] = l.name.split(' ');
              return (
                <li key={l.id} className="flex items-center gap-3 py-3">
                  <Avatar foto={l.photo} texto={iniciales(nombre, resto.slice(-1)[0])} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug">{l.name}</p>
                    <p className="text-sm text-gray-600">{l.roles.map((r) => r.label).join(' · ')}</p>
                  </div>
                  {l.id !== user.id && (
                    <Link href={`/mensajes?nuevo=${ministerioMio ? `ministry:${ministerioMio}` : 'church'}`}
                      className="p-3 -m-1 rounded-full text-gray-500 hover:text-brand-700 hover:bg-brand-50"
                      aria-label={ministerioMio ? `Escribir a tu ministerio` : 'Escribir a la iglesia'}>
                      <MessageSquare className="w-5 h-5" aria-hidden />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
