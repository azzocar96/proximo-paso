-- 041 — Textos de la base que prometían cosas que no pasan (auditoría del 27-nov-2026).
--
-- Cada cambio se hace sobre la definición VIVA de la función (en producción
-- algunas se aplicaron desde copias sin tildes ni comentarios), anclado en el
-- texto exacto y con `raise exception` si el ancla no aparece. Si ya se aplicó,
-- no hace nada.
do $mig$
declare
  cambios text[][] := array[
    -- El GPS daba dos consejos opuestos: la app dice "acércate a una ventana o a
    -- la puerta del salón"; la base decía "sal a un lugar abierto", que puede
    -- dejarte fuera del área permitida.
    array['register_attendance(text, double precision, double precision, double precision)',
          'Sal a un lugar abierto e intenta de nuevo.',
          'Acércate a una ventana o a la puerta del salón e intenta de nuevo.'],
    -- Al menor sin autorización se le prometía asistencia a mano, y la base no
    -- la permite sin inscripción (que exige la autorización).
    array['register_attendance(text, double precision, double precision, double precision)',
          'Avísale a quien atiende la clase para que registre tu asistencia mientras tanto.',
          'Cuando tu representante autorice tu cuenta podrás inscribirte y marcar tu asistencia. Si necesitas ayuda, avísale a quien atiende la clase.'],
    -- "Contacto" ya no existe en la app: ahora es Mensajes.
    array['request_attendance_approval(uuid, text)',
          'Escríbele a la iglesia por Contacto.',
          'Escríbele a la iglesia desde Mensajes.'],
    array['request_active_member(text)',
          'Escribenos desde Contacto y lo revisamos.',
          'Escríbenos desde Mensajes y lo revisamos.'],
    -- "Paso pendiente" ahora dice QUÉ paso es: en el Paso 4 lo que falta suele
    -- ser el test o el Dream Team, y la app ofrece hacerlos ahí mismo.
    array['register_attendance(text, double precision, double precision, double precision)',
          '''code'',''prerequisite_pending'',''message''',
          '''code'',''prerequisite_pending'',''step'',s.step_number,''message'''],
    -- Rutas que hoy solo redirigen.
    array['fn_trg_notify_enrollment()', '''/curso''', '''/inicio''']
  ];
  i int;
  def text;
begin
  for i in 1 .. array_length(cambios, 1) loop
    def := pg_get_functiondef(cambios[i][1]::regprocedure);
    if position(cambios[i][3] in def) > 0 then continue; end if;          -- ya aplicado
    if position(cambios[i][2] in def) = 0 then
      raise exception '041: no encontré "%" en %', cambios[i][2], cambios[i][1];
    end if;
    execute replace(def, cambios[i][2], cambios[i][3]);
  end loop;
end $mig$;

-- Cada anuncio salía dos veces en Avisos: como anuncio y como notificación
-- (que además apuntaba a /anuncios, que solo redirige). Avisos ya muestra los
-- anuncios en su propia sección, así que la notificación duplicada se quita.
drop trigger if exists t_notify_announcement on announcements;
