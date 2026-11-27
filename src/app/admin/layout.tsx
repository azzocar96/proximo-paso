import Link from 'next/link';
import {
  ArrowLeft, LayoutDashboard, BookOpen, CheckSquare, Mic, Users, FileText,
  HandHeart, GraduationCap, HeartHandshake, Megaphone, BarChart3,
  Filter, ScrollText, Settings, ShieldCheck, MessageSquare,
} from 'lucide-react';
import { requireStaff } from '@/lib/auth';

// Nota (Fase 3a): "admin" quedó inerte (ver src/lib/auth.ts) — ya no aparece
// en ningún arreglo de roles aquí. Nivel más alto: superadmin o pastor.
// Lo que se usa cada semana va primero; lo de configurar una vez, en "Más".
const ADMIN_NAV = [
  { href: '/admin', label: 'Resumen', Icon: LayoutDashboard, roles: ['coordinator', 'pastor', 'superadmin'], main: true },
  { href: '/admin/ciclos', label: 'Ciclos y clases', Icon: BookOpen, roles: ['coordinator', 'pastor', 'superadmin'], main: true },
  { href: '/admin/asistencia', label: 'Asistencia', Icon: CheckSquare, roles: ['coordinator', 'pastor', 'superadmin'], main: true },
  { href: '/admin/usuarios', label: 'Personas', Icon: Users, roles: ['pastor', 'superadmin'], main: true },
  { href: '/admin/certificados', label: 'Certificados', Icon: GraduationCap, roles: ['pastor', 'superadmin'], main: true },
  { href: '/admin/oradores', label: 'Quién da cada paso', Icon: Mic, roles: ['pastor', 'superadmin'] },
  { href: '/admin/representantes', label: 'Menores de edad', Icon: ShieldCheck, roles: ['pastor', 'superadmin'] },
  { href: '/admin/evaluaciones', label: 'Test de personalidad', Icon: FileText, roles: ['pastor', 'superadmin'] },
  { href: '/admin/dream-team', label: 'Dream Team', Icon: HandHeart, roles: ['pastor', 'superadmin'] },
  { href: '/admin/ministerios', label: 'Ministerios', Icon: HeartHandshake, roles: ['pastor', 'superadmin'] },
  { href: '/admin/anuncios', label: 'Anuncios', Icon: Megaphone, roles: ['pastor', 'superadmin'] },
  { href: '/mensajes', label: 'Mensajes', Icon: MessageSquare, roles: ['pastor', 'superadmin'] },
  { href: '/admin/reportes', label: 'Descargar listas', Icon: BarChart3, roles: ['pastor', 'superadmin'] },
  { href: '/admin/segmentacion', label: 'Buscar por grupo', Icon: Filter, roles: ['pastor', 'superadmin'] },
  { href: '/admin/auditoria', label: 'Historial de cambios', Icon: ScrollText, roles: ['pastor', 'superadmin'] },
  { href: '/admin/configuracion', label: 'Configuración', Icon: Settings, roles: ['pastor', 'superadmin'] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { role } = await requireStaff();
  const nav = ADMIN_NAV.filter((n) => n.roles.includes(role));
  const principales = nav.filter((n) => (n as any).main);
  const resto = nav.filter((n) => !(n as any).main);
  return (
    <div className="min-h-screen md:flex bg-gray-50/80">
      <aside className="md:w-64 shrink-0 bg-white border-r border-gray-200 md:min-h-screen p-4">
        <Link href="/inicio" className="nav-item !text-gray-500 mb-2">
          <ArrowLeft className="nav-item-icon" aria-hidden /> Volver a la app
        </Link>
        <div className="px-3 pb-3">
          <p className="font-bold text-[15px]">Panel del curso</p>
          <p className="text-xs text-gray-400">
            {role === 'superadmin' || role === 'pastor' ? 'Administrador' : 'Servidor'}
          </p>
        </div>
        {/* En el teléfono eran 17 enlaces en una fila que había que deslizar. */}
        <nav className="grid grid-cols-2 md:grid-cols-1 gap-0.5" aria-label="Panel">
          {principales.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className="nav-item">
              <Icon className="nav-item-icon" aria-hidden /> {label}
            </Link>
          ))}
        </nav>
        {resto.length > 0 && (
          <details className="mt-1 group">
            <summary className="nav-item cursor-pointer list-none"><Settings className="nav-item-icon" aria-hidden /> Más opciones</summary>
            <nav className="grid grid-cols-2 md:grid-cols-1 gap-0.5 pt-1" aria-label="Más opciones del panel">
              {resto.map(({ href, label, Icon }) => (
                <Link key={href} href={href} className="nav-item">
                  <Icon className="nav-item-icon" aria-hidden /> {label}
                </Link>
              ))}
            </nav>
          </details>
        )}
      </aside>
      <main className="flex-1 p-4 md:p-8 max-w-6xl">{children}</main>
    </div>
  );
}
