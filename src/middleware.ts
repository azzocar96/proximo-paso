import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { safeNext } from '@/lib/safe-next';

const PUBLIC_PATHS = ['/', '/sw.js', '/login', '/registro', '/recuperar', '/restablecer', '/privacidad', '/ayuda', '/robots.txt', '/sitemap.xml'];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          cookiesToSet.forEach(({ name, value }: { name: string; value: string }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options as any));
        },
      },
    }
  );
  const { data: { user } } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  // `/autorizar/<token>` es público a propósito: quien lo abre es el padre o la
  // madre del menor, que no tiene cuenta en la app y no tiene por qué tenerla.
  const isPublic = PUBLIC_PATHS.includes(path) || path.startsWith('/verificar')
    || path.startsWith('/auth') || path.startsWith('/autorizar');

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    // El destino completo (ruta + query) para volver después de entrar.
    url.search = '';
    url.searchParams.set('next', path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  // Una sola lectura del perfil por petición para las dos puertas de abajo.
  // Antes eran dos consultas seguidas a la misma fila: una ida y vuelta de más
  // en cada clic de cada persona.
  type Perfil = { must_change_password?: boolean; guardian_authorization_status?: string };
  let perfil: Perfil | null = null;
  if (user && !isPublic) {
    const { data, error } = await supabase
      .from('profiles')
      .select('must_change_password, guardian_authorization_status')
      .eq('id', user.id).maybeSingle();
    if (error) console.error('[middleware/profiles]', error.message);
    perfil = data as Perfil | null;
  }

  // Clave temporal: mientras no la cambie, no puede ir a ningún otro sitio.
  // Si la lectura falló, se deja pasar a propósito: es peor dejar a alguien
  // encerrado fuera de la app que dejarle la clave temporal un rato más.
  if (user && !isPublic && path !== '/cambiar-clave' && perfil?.must_change_password) {
    const url = request.nextUrl.clone();
    url.pathname = '/cambiar-clave';
    url.search = '';
    // Conserva a dónde iba (p. ej. /a/<token> o /admin) para seguir ahí al cambiarla.
    url.searchParams.set('next', path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  // Menor sin el permiso de su representante: la cuenta existe pero no anda.
  // La puerta de verdad está en la base (migración 027); esto es para que no
  // choque contra un error, sino que aterrice en una explicación.
  if (user && !isPublic && path !== '/autorizacion-pendiente' && path !== '/cambiar-clave') {
    const estado = perfil?.guardian_authorization_status;
    if (estado === 'pending' || estado === 'revoked') {
      const url = request.nextUrl.clone();
      url.pathname = '/autorizacion-pendiente';
      url.search = '';
      return NextResponse.redirect(url);
    }
  }

  // Con sesión, la portada ("Crear mi cuenta / Ya tengo cuenta") no tiene sentido:
  // "Volver al inicio" desde Ayuda o Privacidad llevaba ahí.
  if (user && path === '/') return NextResponse.redirect(new URL('/inicio', request.url));

  if (user && ['/login', '/registro'].includes(path)) {
    // Con sesión ya abierta, /login?next=/a/<token> lleva directo al destino
    // (validado: solo rutas internas). Sin `next`, a /inicio como siempre.
    const destino = safeNext(request.nextUrl.searchParams.get('next'));
    return NextResponse.redirect(new URL(destino, request.url));
  }
  return response;
}

export const config = {
  // `.netlify` fuera: ahí vive la función que mantiene despierta la base, y el
  // middleware la estaba devolviendo a /login.
  matcher: ['/((?!_next/static|_next/image|\\.netlify|favicon.ico|icon.svg|manifest.webmanifest|sw.js|.*\\.(?:png|jpg|svg|webp)$).*)'],
};
