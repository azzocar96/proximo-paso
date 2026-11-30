# PRD — Próximo Paso · Comunidad de miembros (v1 · 29-nov-2026)
Para quién y para qué: para quien ya terminó el curso (miembro activo). La app deja de ser solo el curso y pasa a ser
el lugar donde la persona se entera de lo que pasa en la iglesia: eventos, fotos y quién la lidera.

## Decisiones de Jesús (29-nov-2026)
- Publican en el muro general solo los líderes (pastor, administrador, directores, oradores y quien el admin autorice). Los miembros comentan y reaccionan.
- Sin chat privado entre miembros (hay menores). Mensajes: igual que hoy (persona ↔ iglesia, ministerio u orador).
- Quien todavía hace el curso NO ve la parte social (muro, eventos, líderes) hasta terminar. Los Avisos del curso siguen como hoy.
- Primera versión: Eventos · Fotos en el muro · Información de los servidores y directores.

## Requisitos
- [ ] R1 Eventos: el liderazgo crea un evento (título, fecha y hora de la iglesia, lugar, descripción, foto opcional, general o de un ministerio).
- [ ] R2 El miembro activo ve los próximos eventos en orden de fecha y abre el detalle.
- [ ] R3 El miembro marca «Voy» / «Ya no voy»; quien organiza ve cuántos y quiénes van.
- [ ] R4 «Añadir a mi calendario» descarga un .ics con la hora correcta de Orlando.
- [ ] R5 Evento nuevo → notificación dentro de la app a quien puede verlo.
- [ ] R6 Fotos en el muro: el liderazgo adjunta hasta 4 fotos por publicación; se ven solo dentro de la app (bucket privado).
- [ ] R7 Las fotos se reducen en el teléfono antes de subir (≤ 1600 px, ≤ 1 MB) y llevan texto alternativo.
- [ ] R8 Líderes: pantalla con pastores, directores, oradores y servidores: foto, nombre, rol y ministerio, y botón «Escribir» que abre el mensaje con su ministerio o paso.
- [ ] R9 Inicio del miembro activo: próximos 3 eventos y lo último del muro (hoy muestra cosas del curso ya terminado).
- [ ] R10 Navegación: «Comunidad» (muro + eventos + líderes) aparece solo para miembros activos.

## Reglas de negocio
- Un evento de ministerio lo ven los miembros de ese ministerio y el liderazgo; uno general, todos los miembros activos.
- Crea eventos generales: administrador/pastor. Crea eventos de su ministerio: su director.
- Cancelar un evento avisa a quienes marcaron «Voy»; un evento pasado sale de la lista (queda en el historial del admin).
- Borrar una foto o una publicación la quita para todos; queda en `audit_logs` con motivo si la borra alguien que no es el autor.
- En Líderes solo aparecen nombre, foto, rol y ministerio: nunca teléfono, correo, dirección ni fecha de nacimiento.
- Todo acceso por RPC `security definer` (mismo patrón que el muro, migración 012); `anon` sin acceso.
- «Hoy» y las horas, siempre en `church_timezone` (lección 20).

## MVP
Eventos (R1–R3) + Fotos en el muro (R6–R7) + Líderes (R8) + menú Comunidad (R10).

## Por ahora NO
- Publicaciones de miembros sin cargo (decisión de Jesús: solo liderazgo).
- Chat privado entre miembros (menores).
- Recordatorios por correo o push el día antes (no hay correo saliente ni push conectados).
- Videos en el muro (peso y costo de almacenamiento en el plan gratuito).
- Directorio de todos los miembros (solo líderes).
- Pagos o inscripciones con cupo a eventos.
