# BACKLOG — Comunidad de miembros (orden por valor · 29-nov-2026)
Terminado = probado en el render real a 390 px con una cuenta de miembro y otra de participante, nunca «escrito».
Cada migración: probada en rollback + `tests/*.sql` + `has_function_privilege` (anon sin acceso).

## Por hacer (lo que falta para darlo por terminado)
- **Publicar** (espera el «sí» de Jesús): prueba 05 en rollback contra la base → aplicar 045 → claves VAPID y secreto del gancho → desplegar `send-push` → encender `app_settings.push` → push del código.
- **Probar en teléfonos reales**: un iPhone con la app en la pantalla de inicio y un Android; recibir un aviso de evento con la app cerrada.

## En curso (escrito, compila, probado con datos simulados a 390 px; sin publicar)
1. Migración 045 · eventos (`events`, `event_rsvps`, `save_event`, `cancel_event`, `list_events`, `get_event`, `rsvp_event`). Prueba: `tests/05_comunidad.sql`.
2. /eventos (próximos y pasados), /eventos/[id] con «Voy» y la lista de quién va para quien organiza.
3. Crear, editar y cancelar evento (/eventos/nuevo, /eventos/[id]/editar) para admin/pastor y directores de su ministerio.
4. Menú «Comunidad» (muro + eventos + líderes) solo para miembro activo o quien sirve (`fn_my_nav.can_community`); quien cursa va a Inicio con una nota.
5. Bucket privado `comunidad`, fotos en el muro (hasta 4, reducidas en el teléfono, con descripción).
7. /lideres: equipo pastoral, directores, oradores y servidores visibles; «Escribir» abre Mensajes con el destino elegido.
8. Inicio del miembro: próximos eventos y lo último del muro.
9. Avisos de evento nuevo, cambio, cancelación y publicación nueva en el muro.
10. «Añadir a mi calendario» (.ics, hora de Orlando).
11. **Notificaciones en el teléfono (Web Push):** `public/sw.js`, suscripción por teléfono, función de borde `send-push`, número en el ícono, tarjeta «Activar notificaciones» en Inicio y pantalla /notificaciones/ajustes con 6 categorías.

## Terminado
(nada: terminado = publicado y probado en el teléfono)
