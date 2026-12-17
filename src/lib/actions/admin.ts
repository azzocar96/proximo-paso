'use server';
import { createClient } from '@/lib/supabase/server';
import { decirError } from '@/lib/errores';
import { cycleSchema, sessionSchema, announcementSchema, ministrySchema } from '@/lib/schemas';
import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/lib/actions/auth';
import { vigilar } from '@/lib/supabase/vigilar';
import { getSettings, arr } from '@/lib/settings';
import { churchLocalToUtcISO, validTz, todayInChurch } from '@/lib/tz';
import { validarAjuste } from '@/lib/settings-schema';

// Nota (Fase 3a): "admin" quedó inerte (ver src/lib/auth.ts). Nivel más alto: superadmin o pastor.
async function requireStaffAction() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sesión no válida');
  const { data: role } = await vigilar('lib/actions/admin/fn_role', supabase.rpc('fn_role'));
  if (!['coordinator', 'pastor', 'superadmin'].includes(role as string)) throw new Error('No autorizado');
  return { supabase, user, role: role as string };
}
async function requireAdminAction() {
  const ctx = await requireStaffAction();
  if (!['pastor', 'superadmin'].includes(ctx.role)) throw new Error('No autorizado');
  return ctx;
}

// ---------- ciclos ----------
export async function saveCycle(cycleId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const parsed = cycleSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.errors[0].message };
    const d = parsed.data;
    // El formulario manda la hora SIN zona ("2026-11-08T23:59"): es la hora de
    // la iglesia. Guardarla tal cual la volvía UTC (5 h antes en Orlando).
    const settings = await getSettings(['church_timezone', 'step_names']);
    const tz = validTz(settings.church_timezone);
    const regStart = churchLocalToUtcISO(d.registration_start, tz);
    const regEnd = churchLocalToUtcISO(d.registration_end, tz);
    if (d.registration_start && !regStart) return { error: 'Revisa la fecha de inicio de inscripciones.' };
    if (d.registration_end && !regEnd) return { error: 'Revisa la fecha de fin de inscripciones.' };
    if (regStart && regEnd && regEnd <= regStart) return { error: 'El fin de inscripciones tiene que ser después del inicio.' };
    const row = {
      name: d.name, description: d.description || null,
      registration_start: regStart, registration_end: regEnd,
      capacity: d.capacity === '' ? null : d.capacity,
      location_name: d.location_name || null, full_address: d.full_address || null,
      latitude: d.latitude === '' ? null : d.latitude, longitude: d.longitude === '' ? null : d.longitude,
      allowed_radius_meters: d.allowed_radius_meters,
      certificate_delivery_date: d.certificate_delivery_date || null,
    };
    if (cycleId) {
      const { error } = await supabase.from('course_cycles').update(row).eq('id', cycleId);
      if (error) return { error: 'No pudimos guardar el ciclo.' };
      await supabase.rpc('fn_audit', { p_action: 'update_cycle', p_entity: 'course_cycles', p_id: cycleId, p_reason: null, p_details: null });
    } else {
      const { data: { user } } = await supabase.auth.getUser();
      const { data, error } = await supabase.from('course_cycles').insert({ ...row, status: d.status ?? 'draft', created_by: user!.id }).select('id').single();
      if (error) return { error: 'No pudimos crear el ciclo.' };
      // Las 4 sesiones, con el nombre real de cada paso ("Paso 1 · Sígueme"),
      // tomado de app_settings.step_names; si falta alguno, queda "Paso N".
      const stepNames = arr<string>(settings, 'step_names');
      const sesiones = [1, 2, 3, 4].map((i) => {
        const nombre = typeof stepNames[i - 1] === 'string' ? stepNames[i - 1].trim() : '';
        return { cycle_id: data.id, step_number: i, name: nombre ? `Paso ${i} · ${nombre}` : `Paso ${i}` };
      });
      const { error: sesError } = await supabase.from('course_sessions').insert(sesiones);
      if (sesError) {
        // El ciclo ya existe: mejor decirlo que dejar a alguien buscando sesiones que no se crearon.
        console.error('[saveCycle/course_sessions]', sesError.message);
        revalidatePath('/admin/ciclos');
        return { error: 'El ciclo se creó, pero no pudimos crear sus 4 sesiones. Avísale a quien mantiene la app antes de seguir.' };
      }
      revalidatePath('/admin/ciclos');
      redirect(`/admin/ciclos/${data.id}`);
    }
    revalidatePath('/admin/ciclos');
    return { success: 'Ciclo guardado.' };
  } catch (e) {
    if ((e as any)?.digest?.startsWith?.('NEXT_REDIRECT')) throw e;
    return { error: (e as Error).message };
  }
}

/**
 * Archivar saca el ciclo de la lista y de la app, pero no borra nada: se puede
 * recuperar como borrador. Solo cambia el estado; poner `deleted_at` desde aquí
 * lo rechaza la base (la regla de lectura exige deleted_at vacío).
 * Con gente cursando no se archiva: quedaría atada a un ciclo que ya no existe
 * y la base no la dejaría inscribirse en otro.
 */
export async function archiveCycle(cycleId: string, reason: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const motivo = (reason ?? '').trim();
    if (motivo.length < 5) return { error: 'Escribe el motivo (mínimo 5 letras).' };
    const { count, error: cErr } = await supabase.from('enrollments').select('id', { count: 'exact', head: true })
      .eq('cycle_id', cycleId).in('status', ['registered', 'enrolled', 'in_progress', 'requirements_pending']);
    if (cErr || count === null) return { error: 'No pudimos comprobar si hay gente inscrita. Intenta de nuevo.' };
    if (count > 0) return { error: `${count === 1 ? 'Hay 1 persona inscrita' : `Hay ${count} personas inscritas`} en este ciclo. Pásala${count === 1 ? '' : 's'} a otro ciclo o retírala${count === 1 ? '' : 's'} desde su ficha antes de archivarlo.` };
    const { data, error } = await supabase.from('course_cycles').update({ status: 'archived' })
      .eq('id', cycleId).neq('status', 'archived').select('id');
    if (error || !data?.length) return { error: 'No pudimos archivar el ciclo.' };
    await supabase.rpc('fn_audit', { p_action: 'archive_cycle', p_entity: 'course_cycles', p_id: cycleId, p_reason: motivo, p_details: null });
    revalidatePath('/admin/ciclos'); revalidatePath(`/admin/ciclos/${cycleId}`); revalidatePath('/admin'); revalidatePath('/curso'); revalidatePath('/inicio');
    return { success: 'Ciclo archivado.' };
  } catch (e) { return { error: (e as Error).message }; }
}

export async function saveSession(sessionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  try {
    // Solo quien administra (040): un Servidor movía clases sin motivo ni registro.
    const { supabase } = await requireAdminAction();
    const { data: antes } = await supabase.from('course_sessions').select('session_date,start_time').eq('id', sessionId).maybeSingle();
    const parsed = sessionSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.errors[0].message };
    const d = parsed.data;
    const { data: filas, error } = await supabase.from('course_sessions').update({
      name: d.name, description: d.description || null,
      session_date: d.session_date || null, start_time: d.start_time || null, end_time: d.end_time || null,
      location_name: d.location_name || null,
      latitude: d.latitude === '' ? null : d.latitude, longitude: d.longitude === '' ? null : d.longitude,
      allowed_radius_meters: d.allowed_radius_meters === '' ? null : d.allowed_radius_meters,
      min_accuracy_meters: d.min_accuracy_meters === '' ? 100 : d.min_accuracy_meters,
    }).eq('id', sessionId).select('id');
    if (error) return { error: 'No pudimos guardar la clase.' };
    if (!filas?.length) return { error: 'No tienes permiso para cambiar esta clase.' };
    const nuevaFecha = d.session_date || null, nuevaHora = d.start_time || null;
    if (antes && (antes.session_date !== nuevaFecha || (antes.start_time ?? '').slice(0, 5) !== (nuevaHora ?? '').slice(0, 5))) {
      await supabase.rpc('fn_audit', { p_action: 'update_session_date', p_entity: 'course_sessions', p_id: sessionId, p_reason: null,
        p_details: { antes: { fecha: antes.session_date, hora: antes.start_time }, despues: { fecha: nuevaFecha, hora: nuevaHora } } });
    }
    revalidatePath('/admin/ciclos'); revalidatePath('/admin');
    return { success: 'Clase guardada.' };
  } catch (e) { return { error: (e as Error).message }; }
}

export async function assignCoordinator(cycleId: string, email: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { data: prof } = await vigilar('lib/actions/admin/profiles', supabase.from('profiles').select('id').eq('email', email.trim().toLowerCase()).maybeSingle());
    if (!prof) return { error: 'No existe un usuario con ese correo.' };
    const { error } = await supabase.from('cycle_coordinators').insert({ cycle_id: cycleId, user_id: prof.id });
    if (error) return { error: error.code === '23505' ? 'Ya sirve en este ciclo.' : 'No pudimos asignarlo.' };
    await supabase.rpc('fn_audit', { p_action: 'assign_coordinator', p_entity: 'course_cycles', p_id: cycleId, p_reason: null, p_details: { email } });
    revalidatePath(`/admin/ciclos/${cycleId}`);
    return { success: 'Servidor del ciclo asignado.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- ciclo nuevo en un solo paso ----------
/**
 * Crear un ciclo era: un formulario con latitud y longitud escritas a mano, que
 * nacía en "Borrador" (nadie lo veía), y después abrir cada una de las 4 clases
 * para ponerle fecha. Aquí se pide solo lo que cambia de un mes a otro: las
 * cuatro fechas (las elige quien administra) y la hora. El lugar y la ubicación
 * salen del ajuste `class_location`; el nombre, del mes de la primera clase.
 */
export async function createCycleQuick(_prev: FormState, formData: FormData): Promise<FormState> {
  let nuevoId = '';
  try {
    const { supabase, user } = await requireAdminAction();
    const FECHA = /^\d{4}-\d{2}-\d{2}$/;
    const HORA = /^\d{2}:\d{2}$/;
    const fechas = [1, 2, 3, 4].map((n) => String(formData.get(`date_${n}`) ?? ''));
    if (fechas.some((d) => !FECHA.test(d))) return { error: 'Elige la fecha de las cuatro clases.' };
    for (let i = 1; i < 4; i++) if (fechas[i] <= fechas[i - 1]) return { error: `La fecha del Paso ${i + 1} tiene que ser posterior a la del Paso ${i}.` };
    const inicio = String(formData.get('start_time') ?? '');
    const fin = String(formData.get('end_time') ?? '');
    if (!HORA.test(inicio)) return { error: 'Escribe la hora a la que empieza la clase.' };
    if (fin && (!HORA.test(fin) || fin <= inicio)) return { error: 'La hora de fin tiene que ser posterior a la de inicio.' };
    const nombre = String(formData.get('name') ?? '').trim();
    if (nombre.length < 3) return { error: 'Ponle un nombre al ciclo.' };
    const cierre = String(formData.get('registration_end') ?? '');
    if (!FECHA.test(cierre)) return { error: 'Elige hasta qué día se puede inscribir la gente.' };
    const abrir = formData.get('open_now') === 'on';

    const settings = await getSettings(['church_timezone', 'step_names', 'class_location', 'church_address']);
    const tz = validTz(settings.church_timezone);
    const lugar = (settings.class_location ?? {}) as { name?: string; address?: string; latitude?: number; longitude?: number; radius_m?: number };
    if (typeof lugar.latitude !== 'number' || typeof lugar.longitude !== 'number')
      return { error: 'Falta decirle a la app dónde son las clases. Ve a Configuración › Lugar de las clases y guárdalo (se hace una sola vez).' };
    const hoy = todayInChurch(tz);
    if (fechas[0] < hoy) return { error: 'La primera clase no puede ser una fecha que ya pasó.' };

    const { data, error } = await supabase.from('course_cycles').insert({
      name: nombre, status: abrir ? 'registration_open' : 'draft',
      registration_start: new Date().toISOString(),
      registration_end: churchLocalToUtcISO(`${cierre}T23:59`, tz),
      location_name: lugar.name || null, full_address: lugar.address || (typeof settings.church_address === 'string' ? settings.church_address : null),
      latitude: lugar.latitude, longitude: lugar.longitude, allowed_radius_meters: lugar.radius_m ?? 150,
      created_by: user.id,
    }).select('id').single();
    if (error || !data) return { error: 'No pudimos crear el ciclo. Intenta de nuevo.' };

    const stepNames = arr<string>(settings, 'step_names');
    const { error: sesError } = await supabase.from('course_sessions').insert(fechas.map((d, i) => {
      const n = typeof stepNames[i] === 'string' ? stepNames[i].trim() : '';
      return { cycle_id: data.id, step_number: i + 1, name: n ? `Paso ${i + 1} · ${n}` : `Paso ${i + 1}`, session_date: d, start_time: inicio, end_time: fin || null };
    }));
    if (sesError) {
      // Sin sus clases el ciclo no sirve: se deshace para no dejar uno a medias.
      await supabase.from('course_cycles').delete().eq('id', data.id);
      console.error('[createCycleQuick/course_sessions]', sesError.message);
      return { error: 'No pudimos crear las clases del ciclo, así que no se creó nada. Intenta de nuevo.' };
    }
    await supabase.rpc('fn_audit', { p_action: 'create_cycle', p_entity: 'course_cycles', p_id: data.id, p_reason: null, p_details: { fechas } });
    revalidatePath('/admin/ciclos'); revalidatePath('/admin'); revalidatePath('/curso'); revalidatePath('/inicio');
    nuevoId = data.id;
  } catch (e) { return { error: (e as Error).message }; }
  redirect(`/admin/ciclos/${nuevoId}?nuevo=1`);
}

/** Abrir o cerrar inscripciones, o dar el ciclo por terminado, con un botón. */
export async function setCycleStatus(cycleId: string, status: 'draft' | 'registration_open' | 'active' | 'completed'): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { data, error } = await supabase.from('course_cycles').update({ status }).eq('id', cycleId).select('id');
    if (error || !data?.length) return { error: 'No pudimos cambiar el estado del ciclo.' };
    await supabase.rpc('fn_audit', { p_action: 'update_cycle', p_entity: 'course_cycles', p_id: cycleId, p_reason: null, p_details: { status } });
    revalidatePath('/admin/ciclos'); revalidatePath(`/admin/ciclos/${cycleId}`); revalidatePath('/admin'); revalidatePath('/curso'); revalidatePath('/inicio');
    return { success: status === 'registration_open' ? 'Inscripciones abiertas: ya aparece en la app.' : status === 'active' ? 'Inscripciones cerradas. El ciclo sigue en curso.' : status === 'completed' ? 'Ciclo terminado.' : 'Ciclo guardado como borrador.' };
  } catch (e) { return { error: (e as Error).message }; }
}

/**
 * Poner a alguien a atender un ciclo, eligiéndolo de la lista. Antes eran dos
 * pasos en dos pantallas (escribir su correo aquí y cambiarle el rol en
 * Usuarios); si faltaba el segundo, la persona no podía entrar al panel.
 * Si solo es participante, recibe el rol Servidor aquí mismo.
 */
export async function assignCoordinatorById(cycleId: string, userId: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { data: roles } = await supabase.from('user_roles').select('role').eq('user_id', userId);
    const tieneAcceso = (roles ?? []).some((r) => ['coordinator', 'pastor', 'superadmin'].includes(r.role as string));
    if (!tieneAcceso) {
      const { error: eRol } = await supabase.rpc('set_user_role', { p_user: userId, p_role: 'coordinator' });
      if (eRol) return { error: decirError(eRol.message) };
    }
    const { error } = await supabase.from('cycle_coordinators').insert({ cycle_id: cycleId, user_id: userId });
    if (error && error.code !== '23505') return { error: 'No pudimos asignarlo. Intenta de nuevo.' };
    await supabase.rpc('fn_audit', { p_action: 'assign_coordinator', p_entity: 'course_cycles', p_id: cycleId, p_reason: null, p_details: { user_id: userId, rol_dado: !tieneAcceso } });
    revalidatePath(`/admin/ciclos/${cycleId}`);
    return { success: error ? 'Esa persona ya atiende este ciclo.' : 'Listo: ya puede abrir el QR y registrar asistencia de este ciclo.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function removeCoordinator(cycleId: string, coordinatorRowId: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { data, error } = await supabase.from('cycle_coordinators').delete().eq('id', coordinatorRowId).eq('cycle_id', cycleId).select('id');
    if (error || !data?.length) return { error: 'No pudimos quitarlo.' };
    revalidatePath(`/admin/ciclos/${cycleId}`);
    return { success: 'Ya no atiende este ciclo.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- asistencia ----------
export async function openAttendance(sessionId: string, ttlMinutes: number): Promise<{ error?: string; token?: string; expires_at?: string }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc('open_attendance', { p_session: sessionId, p_ttl_minutes: ttlMinutes });
  if (error) return { error: decirError(error.message) };
  const row = Array.isArray(data) ? data[0] : data;
  revalidatePath('/admin');
  return { token: row.token, expires_at: row.expires_at };
}
export async function closeAttendance(sessionId: string): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('close_attendance', { p_session: sessionId });
  if (error) return { error: decirError(error.message) };
  revalidatePath('/admin');
  return { success: 'Asistencia cerrada.' };
}
export async function manualAttendance(sessionId: string, userId: string, reason: string, method: string): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('manual_attendance', { p_session: sessionId, p_user: userId, p_reason: reason, p_method: method });
  if (error) return { error: decirError(error.message) };
  revalidatePath('/admin/asistencia');
  return { success: 'Asistencia registrada.' };
}

export async function removeAttendance(sessionId: string, userId: string, reason: string): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('remove_attendance', { p_session: sessionId, p_user: userId, p_reason: reason });
  if (error) return { error: decirError(error.message) };
  revalidatePath('/admin/asistencia');
  return { success: 'Asistencia eliminada.' };
}
// ---------- inscripciones (tanda C, 27-nov-2026) ----------
// Quien se retira no vuelve solo, y pasar a alguien al ciclo siguiente lo
// decide quien administra: las dos cosas viven en la ficha del participante.
export async function reactivateEnrollment(enrollmentId: string, userId: string, reason: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    if (!reason || reason.trim().length < 5) return { error: 'Escribe el motivo (mínimo 5 caracteres).' };
    const { error } = await supabase.rpc('reactivate_enrollment', { p_enrollment: enrollmentId, p_reason: reason.trim() });
    if (error) return { error: decirError(error.message) };
    revalidatePath(`/admin/participantes/${userId}`);
    return { success: 'Inscripción reactivada. La persona ya ve sus próximas clases.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function moveEnrollment(enrollmentId: string, userId: string, targetCycleId: string, reason: string, keepSteps: boolean): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    if (!targetCycleId) return { error: 'Elige el ciclo al que pasa.' };
    if (!reason || reason.trim().length < 5) return { error: 'Escribe el motivo (mínimo 5 caracteres).' };
    const { error } = await supabase.rpc('move_enrollment', {
      p_enrollment: enrollmentId, p_target_cycle: targetCycleId, p_reason: reason.trim(), p_keep_steps: keepSteps,
    });
    if (error) return { error: decirError(error.message) };
    revalidatePath(`/admin/participantes/${userId}`);
    return { success: keepSteps ? 'Listo: pasó al ciclo nuevo con los pasos que ya tenía.' : 'Listo: pasó al ciclo nuevo y empieza desde el Paso 1.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// Fase 3g: estas dos también se usan desde el buzón de Solicitudes, que ve
// gente que no entra al panel (oradores y servidores de paso). Por eso ahora
// refrescan las dos pantallas y traducen el error a algo legible.
export async function approveAttendanceRequest(id: string, note?: string): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('approve_attendance_request', { p_id: id, p_note: note || null });
  if (error) return { error: error.code === 'P0001' ? error.message : 'No pudimos aprobarla. Intenta de nuevo.' };
  revalidatePath('/admin/asistencia');
  revalidatePath('/solicitudes');
  return { success: 'Asistencia aprobada.' };
}
export async function rejectAttendanceRequest(id: string, reason: string): Promise<FormState> {
  if (!reason || reason.trim().length < 5) {
    return { error: 'Escribe el motivo (mínimo 5 caracteres). La persona lo va a leer.' };
  }
  const supabase = createClient();
  const { error } = await supabase.rpc('reject_attendance_request', { p_id: id, p_reason: reason });
  if (error) return { error: error.code === 'P0001' ? error.message : 'No pudimos rechazarla. Intenta de nuevo.' };
  revalidatePath('/admin/asistencia');
  revalidatePath('/solicitudes');
  return { success: 'Solicitud rechazada.' };
}
export async function overrideRequirement(enrollmentId: string, kind: 'test' | 'dream_team', reason: string): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('admin_override_requirement', { p_enrollment: enrollmentId, p_kind: kind, p_reason: reason });
  if (error) return { error: decirError(error.message) };
  revalidatePath('/admin');
  return { success: 'Excepción registrada (quedó en auditoría).' };
}

// ---------- usuarios / roles ----------
export async function setRole(userId: string, role: string): Promise<FormState> {
  const supabase = createClient();
  // Nadie se cambia el rol a sí mismo: un clic equivocado dejaba la app sin administrador.
  const { data: { user } } = await supabase.auth.getUser();
  if (user?.id === userId) return { error: 'No puedes cambiar tu propio rol. Pídeselo a otro administrador.' };
  const { error } = await supabase.rpc('set_user_role', { p_user: userId, p_role: role });
  if (error) return { error: decirError(error.message) };
  revalidatePath('/admin/usuarios');
  return { success: 'Rol actualizado.' };
}
export async function setAccountStatus(userId: string, status: 'active' | 'suspended'): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { error } = await supabase.from('profiles').update({ account_status: status }).eq('id', userId);
    if (error) return { error: 'No pudimos actualizar la cuenta.' };
    await supabase.rpc('fn_audit', { p_action: 'set_account_status', p_entity: 'profiles', p_id: userId, p_reason: null, p_details: { status } });
    revalidatePath('/admin/usuarios');
    return { success: 'Cuenta actualizada.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- certificados ----------
export async function approveCertificate(certId: string): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('approve_certificate', { p_cert: certId });
  if (error) return { error: decirError(error.message) };
  revalidatePath('/admin/certificados');
  return { success: 'Certificado aprobado y emitido.' };
}
export async function revokeCertificate(certId: string, reason: string): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('revoke_certificate', { p_cert: certId, p_reason: reason });
  if (error) return { error: decirError(error.message) };
  revalidatePath('/admin/certificados');
  return { success: 'Certificado revocado.' };
}
export async function setCertificateStatus(certId: string, status: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    if (!['physical_pending', 'ready_for_pickup', 'delivered'].includes(status)) return { error: 'Estado no permitido.' };
    const { error } = await supabase.from('certificates').update({ status }).eq('id', certId).in('status', ['issued', 'physical_pending', 'ready_for_pickup']);
    if (error) return { error: 'No pudimos actualizar el estado.' };
    revalidatePath('/admin/certificados');
    return { success: 'Estado actualizado.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- ministerios ----------
export async function saveMinistry(ministryId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const parsed = ministrySchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.errors[0].message };
    const d = parsed.data;
    const showContact = d.show_contact === 'on';
    // La misma regla que exige la RPC, pero comprobada ANTES de insertar: si no,
    // al crear un ministerio con la casilla marcada y sin contacto quedaría el
    // ministerio creado y el mensaje de error, y al reintentar se duplicaría.
    if (showContact && !(d.leader_contact || d.reference_contact)) {
      return { error: 'Para publicar el contacto, escribe al menos un teléfono o un correo (el del líder o el de la persona de referencia).' };
    }
    // Nombre, estado y capacidad son cosa del administrador; la ficha que ve la
    // gente (descripción, horario, requisitos y contactos) pasa por el MISMO
    // RPC que usa el director, para que las reglas y la auditoría sean una sola.
    const base = {
      name: d.name, capacity: d.capacity === '' ? null : d.capacity, status: d.status,
    };
    if (!ministryId) {
      const { data: created, error } = await supabase.from('ministries')
        .insert({ ...base, description: d.description || null, requirements: d.requirements || null })
        .select('id').single();
      if (error || !created) return { error: 'No pudimos crear el ministerio.' };
      ministryId = created.id;
    } else {
      const { error } = await supabase.from('ministries').update(base).eq('id', ministryId);
      if (error) return { error: 'No pudimos guardar el ministerio.' };
    }
    const { error: profErr } = await supabase.rpc('update_ministry_profile', {
      p_ministry: ministryId,
      p_description: d.description || '',
      p_requirements: d.requirements || '',
      p_meeting_info: d.meeting_info || '',
      p_leader_name: d.leader_name || '',
      p_leader_contact: d.leader_contact || '',
      p_show_contact: showContact,
      p_reference_name: d.reference_name || '',
      p_reference_contact: d.reference_contact || '',
    });
    if (profErr) return { error: profErr.message };
    revalidatePath('/admin/ministerios');
    revalidatePath('/ministerios');
    revalidatePath('/liderazgo');
    return { success: 'Ministerio guardado.' };
  } catch (e) { return { error: (e as Error).message }; }
}
// ---------- líderes de ministerio (solo superadmin; lo valida la RPC) ----------
export async function assignMinistryLeader(ministryId: string, email: string): Promise<FormState> {
  const supabase = createClient();
  const { data: prof } = await vigilar('lib/actions/admin/profiles', supabase.from('profiles').select('id').eq('email', email.trim().toLowerCase()).maybeSingle());
  if (!prof) return { error: 'No existe un usuario con ese correo.' };
  const { error } = await supabase.rpc('assign_ministry_leader', { p_user: prof.id, p_ministry: ministryId });
  if (error) return { error: decirError(error.message) };
  revalidatePath('/admin/ministerios');
  return { success: 'Líder de ministerio asignado.' };
}
export async function removeMinistryLeader(ministryId: string, userId: string): Promise<FormState> {
  const supabase = createClient();
  const { error } = await supabase.rpc('remove_ministry_leader', { p_user: userId, p_ministry: ministryId });
  if (error) return { error: decirError(error.message) };
  revalidatePath('/admin/ministerios');
  return { success: 'Líder de ministerio removido.' };
}

export async function setAssignmentStatus(assignmentId: string, status: string, notes?: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { error } = await supabase.from('ministry_assignments').update({ status, ...(notes !== undefined ? { notes } : {}) }).eq('id', assignmentId);
    if (error) return { error: 'No pudimos actualizar la asignación.' };
    revalidatePath('/admin/ministerios');
    return { success: 'Asignación actualizada.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function suggestAssignment(ministryId: string, userId: string): Promise<FormState> {
  try {
    const { supabase, user } = await requireAdminAction();
    const { error } = await supabase.from('ministry_assignments')
      .insert({ ministry_id: ministryId, user_id: userId, status: 'suggested', assigned_by: user.id });
    if (error) return { error: error.code === '23505' ? 'Ya existe una asignación con ese ministerio.' : 'No pudimos crearla.' };
    revalidatePath('/admin');
    return { success: 'Sugerencia creada.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- anuncios ----------
export async function saveAnnouncement(annId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const { supabase, user } = await requireAdminAction();
    const parsed = announcementSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: parsed.error.errors[0].message };
    const d = parsed.data;
    const tzAnuncio = validTz((await getSettings(['church_timezone'])).church_timezone);
    const row = {
      title: d.title, content: d.content, audience: d.audience,
      cycle_id: d.audience === 'cycle' && d.cycle_id ? d.cycle_id : null,
      ministry_id: d.audience === 'ministry' && d.ministry_id ? d.ministry_id : null,
      role: d.audience === 'role' && d.role ? d.role : null,
      // datetime-local = hora de la iglesia (antes se guardaba como UTC: 5 h antes).
      publish_at: churchLocalToUtcISO(d.publish_at, tzAnuncio) ?? new Date().toISOString(),
      expires_at: churchLocalToUtcISO(d.expires_at, tzAnuncio), priority: d.priority,
    };
    if (row.expires_at && row.expires_at <= row.publish_at) return { error: 'La fecha en que expira tiene que ser posterior a la de publicación.' };
    const q = annId
      ? supabase.from('announcements').update(row).eq('id', annId)
      : supabase.from('announcements').insert({ ...row, author_id: user.id });
    const { error } = await q;
    if (error) return { error: 'No pudimos guardar el anuncio.' };
    revalidatePath('/admin/anuncios'); revalidatePath('/anuncios');
    return { success: 'Anuncio guardado.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function deleteAnnouncement(annId: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { error } = await supabase.from('announcements').update({ deleted_at: new Date().toISOString() }).eq('id', annId);
    if (error) return { error: 'No pudimos eliminar el anuncio.' };
    revalidatePath('/admin/anuncios');
    return { success: 'Anuncio eliminado.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- contacto ----------
export async function setContactStatus(id: string, status: string): Promise<FormState> {
  try {
    const { supabase, user } = await requireAdminAction();
    const { error } = await supabase.from('contact_requests').update({ status, handled_by: user.id }).eq('id', id);
    if (error) return { error: 'No pudimos actualizar el mensaje.' };
    revalidatePath('/admin/contacto');
    return { success: 'Actualizado.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- configuración ----------
export async function saveSetting(key: string, value: unknown): Promise<FormState> {
  try {
    const { supabase, user } = await requireAdminAction();
    // La forma se valida aquí: un valor mal armado podía romper la portada.
    const v = validarAjuste(key, value);
    if (!v.ok) return { error: v.error };
    // updated_by dice que una PERSONA lo revisó: el Panel lo usa para no dar
    // por hecho un ajuste que solo trae su valor de fábrica.
    const { data: filas, error } = await supabase.from('app_settings').update({ value: JSON.parse(JSON.stringify(v.value)), updated_at: new Date().toISOString(), updated_by: user.id }).eq('key', key).select('key');
    if (error) return { error: 'No pudimos guardar este ajuste. Intenta de nuevo.' };
    if (!filas?.length) return { error: 'No tienes permiso para cambiar este ajuste.' };
    await supabase.rpc('fn_audit', { p_action: 'update_setting', p_entity: 'app_settings', p_id: null, p_reason: null, p_details: { key } });

    // Cada ciclo guarda su propia copia del lugar al crearse, y la asistencia usa
    // esa copia. Si el lugar se corrige después, los ciclos en curso tienen que
    // enterarse, o la gente en el salón recibe "estás fuera del área".
    if (key === 'class_location') {
      const l = v.value as { name?: string; address?: string; latitude: number; longitude: number; radius_m?: number };
      const { data: ciclos, error: cErr } = await supabase.from('course_cycles')
        .update({ latitude: l.latitude, longitude: l.longitude, allowed_radius_meters: l.radius_m ?? 150,
                  location_name: l.name || null, ...(l.address ? { full_address: l.address } : {}) })
        .in('status', ['draft', 'registration_open', 'active']).is('deleted_at', null).select('id');
      if (cErr) return { error: 'El lugar se guardó, pero no pudimos aplicarlo a los ciclos en curso. Intenta guardarlo otra vez.' };
      const ids = (ciclos ?? []).map((c) => c.id);
      if (ids.length) {
        // Una clase con ubicación propia también se corrige; las que no tienen usan la del ciclo.
        await supabase.from('course_sessions').update({ latitude: l.latitude, longitude: l.longitude })
          .in('cycle_id', ids).not('latitude', 'is', null);
        revalidatePath('/admin/ciclos'); revalidatePath('/admin');
        return { success: `Lugar guardado y aplicado a ${ids.length === 1 ? 'el ciclo en curso' : `los ${ids.length} ciclos en curso`}.` };
      }
      revalidatePath('/admin');
    }
    revalidatePath('/admin/configuracion');
    // La portada, la ayuda y la privacidad leen estos ajustes desde una caché de
    // 60 s: al guardar, se vacía para que el cambio se vea al instante.
    updateTag('app_settings');
    return { success: 'Configuración guardada.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- evaluaciones (gestión básica) ----------
export async function createAssessment(title: string, description: string): Promise<FormState> {
  try {
    const { supabase, user } = await requireAdminAction();
    const { error } = await supabase.from('assessments').insert({ title: title.trim(), description: description.trim() || null, created_by: user.id });
    if (error) return { error: 'No pudimos crear la evaluación.' };
    revalidatePath('/admin/evaluaciones');
    return { success: 'Evaluación creada.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function toggleAssessment(id: string, active: boolean): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    if (!active) {
      const activo = (await getSettings(['assessment_active_id'])).assessment_active_id;
      if (activo === id) return { error: 'Este es el test del curso: si lo desactivas, nadie podría hacerlo antes del Paso 4. Primero elige otro con "Usar en el curso".' };
    }
    const { error } = await supabase.from('assessments').update({ is_active: active }).eq('id', id);
    if (error) return { error: 'No pudimos actualizar.' };
    revalidatePath('/admin/evaluaciones');
    return { success: active ? 'Evaluación activada.' : 'Evaluación desactivada.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function addSection(assessmentId: string, title: string, position: number): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { error } = await supabase.from('assessment_sections').insert({ assessment_id: assessmentId, title: title.trim(), position });
    if (error) return { error: 'No pudimos crear la sección.' };
    revalidatePath('/admin/evaluaciones');
    return { success: 'Sección creada.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function addQuestion(sectionId: string, payload: {
  question_type: string; text: string; required: boolean; position: number;
  scale_min?: number; scale_max?: number;
  options?: { text: string; score: number; dimension?: string }[];
}): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const esOpciones = ['single_choice', 'multiple_choice'].includes(payload.question_type);
    if (esOpciones && (payload.options ?? []).filter((o) => o.text).length < 2) return { error: 'Una pregunta de selección necesita al menos dos opciones (una por línea).' };
    const { data: ultima } = await supabase.from('assessment_questions').select('position').eq('section_id', sectionId).order('position', { ascending: false }).limit(1).maybeSingle();
    const { data: q, error } = await supabase.from('assessment_questions').insert({
      section_id: sectionId, question_type: payload.question_type, text: payload.text.trim(),
      required: payload.required, position: (ultima?.position ?? 0) + 1,
      scale_min: payload.scale_min ?? null, scale_max: payload.scale_max ?? null,
    }).select('id').single();
    if (error || !q) return { error: 'No pudimos crear la pregunta.' };
    const opciones = (payload.options ?? []).filter((o) => o.text).map((o, i) => ({
      question_id: q.id, text: o.text, score: o.score, dimension: o.dimension || null, position: i + 1 }));
    if (opciones.length) {
      const { error: eOp } = await supabase.from('assessment_options').insert(opciones);
      if (eOp) {
        await supabase.from('assessment_questions').delete().eq('id', q.id);
        return { error: 'No pudimos guardar las opciones, así que la pregunta no se creó. Intenta de nuevo.' };
      }
    }
    revalidatePath('/admin/evaluaciones');
    return { success: 'Pregunta agregada.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function toggleDreamTeamQuestion(id: string, active: boolean): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { error } = await supabase.from('dream_team_questions').update({ is_active: active }).eq('id', id);
    if (error) return { error: 'No pudimos actualizar.' };
    revalidatePath('/admin/dream-team');
    return { success: 'Actualizado.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function addDreamTeamQuestion(text: string, type: string, optionsCsv: string, required: boolean): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const options = optionsCsv.trim() ? optionsCsv.split(',').map((s) => s.trim()).filter(Boolean) : null;
    if (['single_choice', 'multiple_choice'].includes(type) && (options ?? []).length < 2) return { error: 'Escribe al menos dos opciones, separadas por coma.' };
    const { data: ultimaDt } = await supabase.from('dream_team_questions').select('position').neq('position', 99).order('position', { ascending: false }).limit(1).maybeSingle();
    const siguiente = (ultimaDt?.position ?? 0) + 1;
    const { error } = await supabase.from('dream_team_questions').insert({
      question_type: type, text: text.trim(), options: options ? JSON.parse(JSON.stringify(options)) : null,
      required, position: siguiente });
    if (error) return { error: 'No pudimos crear la pregunta.' };
    revalidatePath('/admin/dream-team');
    return { success: 'Pregunta creada.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// Corregir y borrar: antes una pregunta mal escrita se quedaba para siempre.
export async function updateQuestion(id: string, text: string, required: boolean): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    if (text.trim().length < 3) return { error: 'Escribe el texto de la pregunta.' };
    const { data, error } = await supabase.from('assessment_questions').update({ text: text.trim(), required }).eq('id', id).select('id');
    if (error || !data?.length) return { error: 'No pudimos guardar la pregunta.' };
    revalidatePath('/admin/evaluaciones'); revalidatePath('/test');
    return { success: 'Pregunta actualizada.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function deleteQuestion(id: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { count } = await supabase.from('assessment_answers').select('id', { count: 'exact', head: true }).eq('question_id', id);
    if ((count ?? 0) > 0) return { error: 'Esta pregunta ya tiene respuestas de participantes y no se puede borrar. Puedes corregir su texto, o crear un test nuevo y usarlo en el flujo.' };
    await supabase.from('assessment_options').delete().eq('question_id', id);
    const { data, error } = await supabase.from('assessment_questions').delete().eq('id', id).select('id');
    if (error || !data?.length) return { error: 'No pudimos borrar la pregunta.' };
    revalidatePath('/admin/evaluaciones'); revalidatePath('/test');
    return { success: 'Pregunta borrada.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function renameSection(id: string, title: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    if (title.trim().length < 2) return { error: 'Escribe el nombre de la sección.' };
    const { data, error } = await supabase.from('assessment_sections').update({ title: title.trim() }).eq('id', id).select('id');
    if (error || !data?.length) return { error: 'No pudimos guardar la sección.' };
    revalidatePath('/admin/evaluaciones');
    return { success: 'Sección actualizada.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function deleteSection(id: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { count } = await supabase.from('assessment_questions').select('id', { count: 'exact', head: true }).eq('section_id', id);
    if ((count ?? 0) > 0) return { error: 'Primero borra las preguntas de esta sección.' };
    const { data, error } = await supabase.from('assessment_sections').delete().eq('id', id).select('id');
    if (error || !data?.length) return { error: 'No pudimos borrar la sección.' };
    revalidatePath('/admin/evaluaciones');
    return { success: 'Sección borrada.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function deleteAssessment(id: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const activo = (await getSettings(['assessment_active_id'])).assessment_active_id;
    if (activo === id) return { error: 'Este es el test que se está usando en el curso. Elige otro con "Usar en el curso" antes de borrarlo.' };
    // Borrado suave: las respuestas de quienes ya lo hicieron se conservan.
    const { data, error } = await supabase.from('assessments').update({ deleted_at: new Date().toISOString(), is_active: false }).eq('id', id).select('id');
    if (error || !data?.length) return { error: 'No pudimos borrar el test.' };
    revalidatePath('/admin/evaluaciones');
    return { success: 'Test borrado.' };
  } catch (e) { return { error: (e as Error).message }; }
}
/**
 * "Usar en el curso": antes eran dos interruptores (Activar y Usar en el curso)
 * y bastaba olvidar uno para que todos vieran "La iglesia aún no configuró el
 * test". Ahora es un solo paso: exige preguntas, lo activa y lo deja en el curso.
 */
export async function useAssessmentInCourse(id: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { data: secciones } = await supabase.from('assessment_sections').select('id').eq('assessment_id', id);
    const ids = (secciones ?? []).map((s) => s.id);
    const { count } = ids.length
      ? await supabase.from('assessment_questions').select('id', { count: 'exact', head: true }).in('section_id', ids)
      : { count: 0 };
    if (!count) return { error: 'Este test todavía no tiene preguntas. Agrégale al menos una antes de usarlo en el curso.' };
    const { data: act, error } = await supabase.from('assessments').update({ is_active: true }).eq('id', id).is('deleted_at', null).select('id');
    if (error || !act?.length) return { error: 'No pudimos activar el test.' };
    const r = await saveSetting('assessment_active_id', id);
    if (r?.error) return r;
    revalidatePath('/admin/evaluaciones'); revalidatePath('/admin'); revalidatePath('/test');
    return { success: 'Listo: este es ahora el test del curso.' };
  } catch (e) { return { error: (e as Error).message }; }
}
/** Modo del test: no se guarda "enlace externo" sin enlace (dejaba a todos atascados antes del Paso 4). */
export async function saveTestMode(mode: string, externalUrl: string): Promise<FormState> {
  try {
    await requireAdminAction();
    const url = externalUrl.trim();
    if (mode === 'external_url' && !/^https?:\/\/\S+$/.test(url)) return { error: 'Para usar un test externo escribe su enlace completo (empieza por https://).' };
    if (mode === 'external_url') {
      const activo = (await getSettings(['assessment_active_id'])).assessment_active_id;
      if (!activo) return { error: 'Antes elige un test con "Usar en el curso": ahí queda registrado quién lo completó.' };
      const r = await saveSetting('assessment_external_url', url);
      if (r?.error) return r;
    }
    const r2 = await saveSetting('assessment_mode', mode);
    if (r2?.error) return r2;
    revalidatePath('/admin/evaluaciones'); revalidatePath('/test');
    return { success: 'Modo del test guardado.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function updateDreamTeamQuestion(id: string, text: string, required: boolean): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    if (text.trim().length < 5) return { error: 'Escribe el texto de la pregunta.' };
    const { data, error } = await supabase.from('dream_team_questions').update({ text: text.trim(), required }).eq('id', id).select('id');
    if (error || !data?.length) return { error: 'No pudimos guardar la pregunta.' };
    revalidatePath('/admin/dream-team'); revalidatePath('/dream-team');
    return { success: 'Pregunta actualizada.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function deleteDreamTeamQuestion(id: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { count } = await supabase.from('dream_team_answers').select('id', { count: 'exact', head: true }).eq('question_id', id);
    if ((count ?? 0) > 0) return { error: 'Esta pregunta ya tiene respuestas y no se puede borrar. Puedes desactivarla: deja de mostrarse y las respuestas se conservan.' };
    const { data, error } = await supabase.from('dream_team_questions').delete().eq('id', id).select('id');
    if (error || !data?.length) return { error: 'No pudimos borrar la pregunta.' };
    revalidatePath('/admin/dream-team'); revalidatePath('/dream-team');
    return { success: 'Pregunta borrada.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- oradores (Fase 3a) ----------
export async function assignStepSpeaker(step: number, email: string, bio: string, phone: string): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { data: prof } = await vigilar('lib/actions/admin/profiles', supabase.from('profiles').select('id').eq('email', email.trim().toLowerCase()).maybeSingle());
    if (!prof) return { error: 'No existe un usuario con ese correo.' };
    const { error } = await supabase.rpc('assign_step_speaker', { p_step: step, p_user: prof.id, p_bio: bio || null, p_phone: phone || null });
    if (error) return { error: decirError(error.message) };
    revalidatePath('/admin/oradores');
    return { success: 'Orador asignado.' };
  } catch (e) { return { error: (e as Error).message }; }
}
export async function removeStepSpeaker(step: number): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { error } = await supabase.rpc('remove_step_speaker', { p_step: step });
    if (error) return { error: decirError(error.message) };
    revalidatePath('/admin/oradores');
    return { success: 'Orador quitado.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- miembro activo (Fase 3a) ----------
export async function setActiveMember(userId: string, active: boolean): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { error } = await supabase.rpc('set_active_member', { p_user: userId, p_active: active });
    if (error) return { error: decirError(error.message) };
    revalidatePath(`/admin/participantes/${userId}`);
    revalidatePath('/admin/usuarios');
    return { success: active ? 'Marcado como miembro activo.' : 'Se quitó miembro activo.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- reprogramar/cancelar una clase (Fase 3a) ----------
export async function cancelAndRescheduleSession(
  sessionId: string, mode: 'same_week' | 'next_week', newDate: string | null, reason: string
): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { error } = await supabase.rpc('cancel_and_reschedule_session', {
      p_session: sessionId, p_mode: mode, p_new_date: mode === 'same_week' ? newDate : null, p_reason: reason,
    });
    if (error) return { error: decirError(error.message) };
    const { data: sess } = await vigilar('lib/actions/admin/course_sessions', supabase.from('course_sessions').select('cycle_id').eq('id', sessionId).maybeSingle());
    revalidatePath('/admin/ciclos');
    if (sess?.cycle_id) revalidatePath(`/admin/ciclos/${sess.cycle_id}`);
    return { success: mode === 'same_week' ? 'Clase reprogramada.' : 'Ciclo corrido una semana.' };
  } catch (e) { return { error: (e as Error).message }; }
}

// ---------- sesión de certificación (Fase 3a) ----------
// Cuando el ciclo cae en un mes de 5 domingos, la entrega de certificados
// es una 5ª sesión REAL (step_number=5, is_certification=true), con su
// propia fecha y asistencia. Solo puede existir una por ciclo.
export async function createCertificationSession(cycleId: string, date: string | null): Promise<FormState> {
  try {
    const { supabase } = await requireAdminAction();
    const { data: existing } = await vigilar('lib/actions/admin/course_sessions', supabase.from('course_sessions')
      .select('id').eq('cycle_id', cycleId).eq('is_certification', true).maybeSingle());
    if (existing) return { error: 'Este ciclo ya tiene una sesión de certificación.' };
    const { error } = await supabase.from('course_sessions').insert({
      cycle_id: cycleId, step_number: 5, is_certification: true,
      name: 'Entrega de certificados', session_date: date || null,
    });
    if (error) return { error: decirError(error.message) };
    await supabase.rpc('fn_audit', {
      p_action: 'create_certification_session', p_entity: 'course_sessions',
      p_id: cycleId, p_reason: null, p_details: null,
    });
    revalidatePath(`/admin/ciclos/${cycleId}`);
    return { success: 'Sesión de certificación creada.' };
  } catch (e) { return { error: (e as Error).message }; }
}
