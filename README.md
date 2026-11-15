# Próximo Paso — App del curso de la iglesia

Aplicación web completa (producción) para el curso "Próximo Paso": registro, inscripción por ciclos,
asistencia con QR + geolocalización, test de personalidad, formulario Dream Team, certificados digitales
con verificación pública y vinculación a ministerios.

**Stack:** Next.js 14 (App Router, TypeScript, Server Actions) · Tailwind CSS · Supabase (Auth + Postgres con RLS + Storage) · Netlify · mobile-first · preparada para PWA.

## Estado (verificado el 15-nov-2026)
En producción en https://proximo-paso.netlify.app (Netlify, despliegue continuo desde `main`), con
usuarios reales desde el 8-nov-2026.
Base en Supabase con las migraciones **001–032 aplicadas**; **033, 034 y 035 escritas y probadas en
rollback contra producción, sin aplicar** (se corren en el SQL Editor, en orden).
El detalle vivo y el porqué de cada decisión están en `_MEMORIA\app-iglesia.md` (fuera del repo).

## Estructura
```
supabase/migrations/ 001–035, numeradas; se aplican en orden y una por una
supabase/            seeds de demostración (solo desarrollo), guía de Supabase y mantenimiento/ (SQL de una sola vez)
src/app/(auth)/      login, registro, recuperar, restablecer, cambiar-clave, autorizacion-pendiente
src/app/(app)/       la app del participante y del miembro (inicio, curso, progreso, escanear, test,
                     dream-team, certificado, ministerios, muro, mensajes, notificaciones, servicio, orador…)
src/app/admin/       panel de administración (ciclos, QR, asistencia, certificados, representantes,
                     oradores, ministerios, usuarios, segmentación, reportes, configuración, auditoría)
src/app/liderazgo/   panel del director de ministerio
src/app/autorizar/   enlace público del representante de un menor
src/app/verificar/   verificación pública de certificados
src/app/ayuda/       ayuda en lenguaje llano · src/app/privacidad/ política
src/app/api/         PDF de certificados, exportación CSV
src/lib/             clientes Supabase, auth, schemas Zod, server actions
src/middleware.ts    puertas de sesión, clave temporal y menor pendiente (con `src/` va AQUÍ, no en la raíz)
netlify/functions/   función programada que evita que Supabase gratuito se pause
tests/               vitest (unitarias) y `*.sql` en transacción con rollback contra la base
scripts/             creación de cuentas demo (solo desarrollo)
material/            afiche con el QR de registro y guía de revisión (PDF)
```

## Instalación (desarrollo)
1. **Requisitos:** Node 18+.
2. `npm install`
3. Configurar Supabase → sigue **`supabase/README-SUPABASE.md`** (crear proyecto, correr las migraciones en orden, buckets, auth).
4. Copiar `.env.example` a `.env` y pegar las claves del proyecto.
5. Cuentas demo: `node scripts/create-demo-users.mjs`, luego ejecutar `supabase/seed.sql` en el SQL Editor.
6. `npm run dev` → http://localhost:3000

### Cuentas demo (solo desarrollo)
`scripts/create-demo-users.mjs` crea cuentas `@demo.local` para un entorno local. **En producción
esas cuentas están desarmadas** (sin roles ni cargos desde agosto de 2026) y no sirven para entrar
al panel. Los roles vigentes son: participante · coordinador (servidor) · orador · director de
ministerio · administrador y pastor (mismo nivel).

## Pruebas
`npm test` — valida schemas Zod (registro/contacto/ciclo), generación CSV y la fórmula Haversine
(réplica de la función SQL usada por el servidor). Las reglas de la base se prueban con `tests/*.sql`
(ver `tests/README.md`). Flujo E2E manual sugerido en `DECISIONES-PENDIENTES.md`.

## Despliegue en Netlify
1. Subir el repo a GitHub (no incluyas `.env`).
2. Netlify → Add new site → Import from Git. El `netlify.toml` ya configura el plugin de Next.js.
3. Variables de entorno (Site settings → Environment):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (solo servidor; Netlify no la expone al cliente)
   - `NEXT_PUBLIC_SITE_URL` = https://TU-SITIO.netlify.app
4. En Supabase → Auth → URL Configuration: agregar la URL de Netlify a las Redirect URLs.
5. Correo saliente: **aún no conectado** (`email_outbound_ready = false`); la app lo avisa en pantalla. Se activa con SMTP propio en Supabase.

## Seguridad (resumen)
- RLS activo en **todas** las tablas; helpers `fn_role()`, `fn_is_admin()`, `fn_is_coordinator_of()`.
- Toda mutación sensible pasa por funciones `SECURITY DEFINER` (asistencia, inscripción, certificados, roles) — el navegador nunca decide.
- QR: token opaco de 32 bytes con expiración y revocación; exclusivo por sesión; validación completa en servidor (Haversine + radio + precisión + ventana + prerrequisitos + duplicados; duplicados también bloqueados por UNIQUE en BD).
- Privacidad: no se guardan coordenadas exactas; solo distancia, precisión y resultado. La ubicación solo se pide al registrar asistencia.
- Excepciones administrativas siempre con motivo → `audit_logs`.
- Service role solo en servidor. Validación Zod en todas las entradas. Archivos: 3 MB máx., solo JPG/PNG/WebP.
- Resultados del test: privados (dueño + administradores).

## Configuración del negocio (Admin → Configuración)
Nombre de iglesia/curso, marca, contacto, política de privacidad editable, firmas del certificado,
aprobación semiautomática de certificados, modo del test (interno/URL externa), duración del QR,
edad mínima/menores. Lo que no estaba definido en el negocio es configurable, no está codificado rígido.
