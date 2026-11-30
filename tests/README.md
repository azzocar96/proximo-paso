# Pruebas de las reglas de la base

Cada archivo es una transacción completa que **termina en `rollback`**: se
puede correr contra producción sin dejar rastro. Se pegan tal cual en el SQL
Editor de Supabase (o `psql`) y se lee el resultado de los `raise notice`.

Regla de la casa (lección nº 6 de la Bitácora): **una regla solo existe si se
la vio fallar ejecutando el camino real**, no leyendo el código. Estas pruebas
son ese camino real, guardado para repetirlo después de cada migración.

| Archivo | Qué comprueba |
|---|---|
| `01_inscripcion_tardia.sql` | Un ciclo cuya primera clase ya pasó rechaza la inscripción con el mensaje amable (migración 025). |
| `02_menor_y_representante.sql` | Un menor nace `pending`, no puede inscribirse, el enlace del representante lo desbloquea, el enlace usado dice `ya_autorizado` y los avisos quedan en la bandeja (026 + 027). |
| `03_permisos.sql` | `anon` no lee tablas sensibles ni ejecuta ninguna función fuera de la lista blanca (031, 033); `authenticated` sí puede lo suyo (lecciones 1, 2 y 8). |
| `04_fechas_de_la_iglesia.sql` | "Hoy" es la fecha de `church_timezone`, no la de UTC: inscripción tardía (034) y QR de una clase sin fecha (035). Devuelve una tabla: todas las filas `ok = true`. |
| `05_comunidad.sql` | Comunidad y notificaciones (045): eventos por audiencia, «Voy», quién va solo para quien organiza, líderes sin datos de contacto, quien cursa no ve nada, fotos solo para quien ve la publicación, anon sin acceso. Incluye la migración: sobre una base que ya la tiene, se corre desde el bloque `do`. |

El conector de Supabase no muestra los `raise notice`: si una prueba no lanza
`PRUEBA FALLIDA`, pasó. Las unitarias de TypeScript (`npm test`) cubren además
`safeNext` (destino tras el login, sin redirect abierto) y `tz` (hora de la iglesia ↔ UTC).

Si una prueba lanza `PRUEBA FALLIDA`, la migración que dice no está aplicada
o alguien la rompió después. Nada de "seguro que funciona".

Cómo se simula a una persona con sesión dentro de la transacción:

```sql
set local role authenticated;
select set_config('request.jwt.claims',
  jsonb_build_object('sub', '<uuid>', 'role', 'authenticated')::text, true);
```

Los UUID se buscan **antes** de cambiar de rol: con RLS activo, `authenticated`
no ve las filas de otros.
