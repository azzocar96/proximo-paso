import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getActiveEnrollment } from '@/lib/course';

// "Mi curso" se fusionó (26-nov-2026): inscribirse vive en Inicio y los datos
// del curso, con la opción de retirarse, en Mi avance. La ruta se conserva
// para enlaces viejos. (EnrollButton y WithdrawButton siguen en ./ui.)
export default async function CursoPage() {
  const { supabase, user } = await requireUser();
  const enrollment = await getActiveEnrollment(supabase, user.id);
  redirect(enrollment ? '/progreso' : '/inicio');
}
