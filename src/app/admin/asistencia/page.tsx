import { requireStaff } from '@/lib/auth';
import { AttendancePanel } from './ui';
import { vigilar } from '@/lib/supabase/vigilar';
import { utcToChurchLocal } from '@/lib/tz';

export const metadata = { title: 'Asistencia' };
export default async function AsistenciaAdminPage(props: { searchParams: Promise<{ sesion?: string }> }) {
  const searchParams = await props.searchParams;
  const { supabase } = await requireStaff();
  // Antes: orden descendente con las sesiones SIN fecha primero (así ordena
  // Postgres), y la que venía elegida era una sin fecha. Ahora: con fecha
  // primero, sin ciclos archivados, y viene elegida la clase de HOY (o la
  // última que ya pasó).
  const { data: sessions } = await vigilar('app/admin/asistencia/course_sessions', supabase.from('course_sessions')
    .select('id,step_number,name,session_date,status,is_certification, course_cycles!inner(name,status,deleted_at)')
    .is('course_cycles.deleted_at', null).not('course_cycles.status', 'in', '("archived","cancelled")')
    .order('session_date', { ascending: false, nullsFirst: false }).limit(60));
  const hoy = utcToChurchLocal(new Date().toISOString()).slice(0, 10);
  const deHoy = (sessions ?? []).find((s: any) => s.session_date === hoy);
  const ultimaPasada = (sessions ?? []).find((s: any) => s.session_date && s.session_date <= hoy);
  const selected = searchParams.sesion ?? deHoy?.id ?? ultimaPasada?.id ?? (sessions?.[0]?.id ?? null);
  let records: any[] = [], enrolled: any[] = [];
  if (selected) {
    const [{ data: r }, { data: s }] = await Promise.all([
      supabase.from('attendance_records')
        .select('id,user_id,method,result,distance_meters,accuracy_meters,recorded_at,manual_reason, profiles!attendance_records_user_id_fkey(first_name,last_name,email)')
        .eq('session_id', selected).order('recorded_at'),
      supabase.from('course_sessions').select('cycle_id').eq('id', selected).single()
        .then(async ({ data: sess }) => sess
          ? supabase.from('enrollments').select('user_id,status, profiles(first_name,last_name,email)')
              .eq('cycle_id', sess.cycle_id).not('status', 'in', '("withdrawn","cancelled")')
          : { data: [] } as any),
    ]);
    records = r ?? []; enrolled = s ?? [];
  }
  const { data: pendingRequests } = await vigilar('app/admin/asistencia/attendance_records', supabase.from('attendance_records')
    .select('id,user_id,request_note,recorded_at,session_id, profiles!attendance_records_user_id_fkey(first_name,last_name,email), course_sessions(step_number,name,session_date,is_certification,course_cycles(name))')
    .eq('result', 'pending_approval').order('recorded_at'));
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">Asistencia — corrección manual</h1>
      <AttendancePanel sessions={sessions ?? []} selectedId={selected} todayId={deHoy?.id ?? null} records={records} enrolled={enrolled} pendingRequests={pendingRequests ?? []} />
    </div>
  );
}
