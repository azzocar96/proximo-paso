'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/muro', label: 'Muro' },
  { href: '/eventos', label: 'Eventos' },
  { href: '/lideres', label: 'Líderes' },
];

// Las tres partes de la Comunidad, a un toque entre sí.
export function ComunidadTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Comunidad" className="flex gap-1 border-b border-gray-200 -mx-4 px-4 overflow-x-auto">
      {TABS.map((t) => {
        const activa = path === t.href || path.startsWith(t.href + '/');
        return (
          <Link key={t.href} href={t.href} aria-current={activa ? 'page' : undefined}
            className={`relative px-3 py-3 text-sm font-semibold whitespace-nowrap transition-colors ${activa ? 'text-brand-700' : 'text-gray-500 hover:text-gray-900'}`}>
            {t.label}
            {activa && <span aria-hidden className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand-700" />}
          </Link>
        );
      })}
    </nav>
  );
}
