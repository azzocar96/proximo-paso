import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-next';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  // Antes: `${origin}${next}` sin filtrar. Con next=@otro-sitio.com eso arma
  // https://nuestro-sitio@otro-sitio.com, que el navegador abre en OTRO dominio.
  const next = safeNext(searchParams.get('next'));
  if (code) {
    const supabase = createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, request.url));
  }
  return NextResponse.redirect(new URL('/login?error=enlace-invalido', request.url));
}
