import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { CYCLE_LABEL, fmtDate } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { vigilar } from '@/lib/supabase/vigilar';

export const metadata = { title: 'Ciclos' };
export default async function CiclosPage() {
  const { supabase, role } = await requireStaff();
  const { data: cycles } = await vigilar('app/admin/ciclos/course_cycles', supabase.from('course_cycles').select('*')
    .is('deleted_at', null).order('created_at', { ascending: false }));
  // Nota (Fase 3a): "admin" quedó inerte — el nivel más alto ahora es pastor/superadmin.
  const isAdmin = ['pastor', 'superadmin'].includes(role);
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Ciclos del curso</h1>
        {isAdmin && <Link href="/admin/ciclos/nuevo" className="btn-primary !py-2">+ Nuevo ciclo</Link>}
      </div>
      <div className="grid gap-3">
        {(cycles ?? []).map((c) => (
          <Link key={c.id} href={`/admin/ciclos/${c.id}`} className="card hover:shadow-md flex justify-between items-center">
            <div>
              <p className="font-bold">{c.name}</p>
              <p className="text-xs text-gray-500">
                {c.registration_end ? `Inscripciones hasta el ${fmtDate(c.registration_end)}` : 'Sin fecha de cierre de inscripciones'}
                {c.capacity ? ` · Cupos: ${c.capacity}` : ''}
              </p>
            </div>
            <StatusBadge status={c.status} label={CYCLE_LABEL[c.status]} />
          </Link>
        ))}
        {(cycles ?? []).length === 0 && (
          <div className="card space-y-3">
            <p className="font-semibold">Todavía no hay ningún ciclo</p>
            <p className="text-sm text-gray-600">Un ciclo son las cuatro clases de un mes. Mientras no haya uno abierto, nadie puede inscribirse.</p>
            {isAdmin
              ? <Link href="/admin/ciclos/nuevo" className="btn-primary w-full text-center block">Crear el primer ciclo</Link>
              : <p className="text-sm text-gray-600">Lo crea un administrador o el pastor.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
