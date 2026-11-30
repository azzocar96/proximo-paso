# BACKLOG — Comunidad de miembros (orden por valor · 29-nov-2026)
Terminado = probado en el render real a 390 px con una cuenta de miembro y otra de participante, nunca «escrito».
Cada migración: probada en rollback + `tests/*.sql` + `has_function_privilege` (anon sin acceso).

## Por hacer
1. **Migración 045 · eventos**: tablas `events` y `event_rsvps`, RPC `create_event`, `update_event`, `cancel_event`, `list_events`, `rsvp_event`. ✔ Prueba SQL: miembro ve general, no ve el de otro ministerio; participante no ve nada; anon nada.
2. **Pantalla /comunidad/eventos** (lista + detalle + «Voy»). ✔ Render 390 px: lista, vacío, detalle, «Voy» cambia y cuenta.
3. **Crear/editar/cancelar evento** en Admin y en el panel del director. ✔ Crear uno real de prueba en rollback; cancelar avisa.
4. **Menú Comunidad solo para miembro activo** (`fn_my_features`). ✔ Participante no lo ve y /comunidad redirige a Inicio.
5. **Migración 046 · fotos del muro**: bucket privado `wall`, columna `images` en `posts`, URLs firmadas desde la RPC. ✔ Sin sesión la URL no abre; con sesión sí.
6. **Subir fotos al publicar** (hasta 4, reducidas en el teléfono, texto alternativo). ✔ Foto de 6 MB sube como < 1 MB; se ve en el muro.
7. **Migración 047 + pantalla /comunidad/lideres**: RPC `list_leaders` (nombre, foto, rol, ministerio) y botón «Escribir». ✔ La respuesta no trae teléfono ni correo.
8. **Inicio del miembro activo**: próximos 3 eventos + lo último del muro. ✔ Render con y sin eventos.
9. **Notificación de evento nuevo** (R5) con el sistema de notificaciones de la 029. ✔ Aparece en Avisos de un miembro.
10. **.ics «Añadir a mi calendario»** (R4). ✔ Se abre en iPhone y Android a la hora de Orlando.

## En curso
(nada)

## Terminado
(nada)
