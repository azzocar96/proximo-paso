'use client';
import {
  Home, TrendingUp, ScanLine, Bell, User, HeartHandshake, MessageSquare, Menu,
  Mic, Wrench, Users, Newspaper, Inbox, HandHeart, UsersRound,
} from 'lucide-react';
import { NavLink } from './NavLink';

// Los íconos viven AQUÍ, del lado del cliente. Un componente de servidor no
// puede pasar un ícono (una función) como prop a uno de cliente: compila, el
// build pasa, y revienta en producción en cuanto alguien entra con sesión.
// Ese fue el error "Algo salió mal de nuestro lado" del 18-sep.
const NAV = [
  { href: '/inicio', label: 'Inicio', Icon: Home },
  { href: '/progreso', label: 'Mi avance', Icon: TrendingUp },
  { href: '/escanear', label: 'Asistir', Icon: ScanLine },
  { href: '/notificaciones', label: 'Avisos', Icon: Bell },
  { href: '/perfil', label: 'Perfil', Icon: User },
];

// La Comunidad (muro general, eventos y líderes) vive bajo /muro, /eventos y /lideres.
const COMUNIDAD = { href: '/muro', label: 'Comunidad', Icon: UsersRound, tambien: ['/eventos', '/lideres'] };

export type NavFlags = {
  canSeeMinistries: boolean; canSeeWall: boolean; canSeeCommunity?: boolean;
  isServant: boolean; isLeader: boolean; isSpeaker: boolean; isStaff: boolean;
};

export function SideNav({ f }: { f: NavFlags }) {
  return (
    <>
      {NAV.map((item) => <NavLink key={item.href} {...item} />)}
      {f.canSeeMinistries && <NavLink href="/ministerios" label="Ministerios" Icon={HeartHandshake} />}
      {f.canSeeCommunity ? <NavLink {...COMUNIDAD} /> : f.canSeeWall && <NavLink href="/muro" label="Muro" Icon={Newspaper} />}
      <NavLink href="/solicitudes" label="Solicitudes" Icon={Inbox} />
      <NavLink href="/mensajes" label="Mensajes" Icon={MessageSquare} />
      {(f.isSpeaker || f.isStaff || f.isLeader || f.isServant) && <div className="my-2 border-t border-gray-100" />}
      {f.isServant && <NavLink href="/servicio" label="Mi servicio" Icon={HandHeart} accent />}
      {f.isLeader && <NavLink href="/liderazgo" label="Mi ministerio" Icon={Users} accent />}
      {f.isSpeaker && <NavLink href="/orador" label="Mi paso" Icon={Mic} accent />}
      {f.isStaff && <NavLink href="/admin" label="Panel admin" Icon={Wrench} accent />}
    </>
  );
}

// En el teléfono solo caben cinco. El cuarto cambia según quién es: quien
// atiende clases necesita el Panel a un toque (era Perfil → Panel admin → …),
// el miembro activo su Muro, y el resto los Anuncios.
export function BottomNav({ f }: { f?: NavFlags }) {
  const mas = { href: '/perfil', label: 'Más', Icon: Menu };
  // Quien ya terminó el curso (o sirve) vive en la Comunidad: el curso pasa a «Más».
  if (f?.canSeeCommunity) {
    const tercero = f.isStaff ? { href: '/admin', label: 'Panel', Icon: Wrench }
      : f.isServant ? { href: '/servicio', label: 'Servicio', Icon: HandHeart }
      : { href: '/mensajes', label: 'Mensajes', Icon: MessageSquare };
    const items = [NAV[0], COMUNIDAD, tercero, NAV[3], mas];
    return (
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-gray-200 grid grid-cols-5 z-40 pb-[env(safe-area-inset-bottom)]" aria-label="Navegación principal">
        {items.map((item) => <NavLink key={item.href} {...item} variant="bottom" />)}
      </nav>
    );
  }
  const cuarto = f?.isStaff ? { href: '/admin', label: 'Panel', Icon: Wrench }
    : f?.isServant ? { href: '/servicio', label: 'Servicio', Icon: HandHeart }
    : f?.canSeeWall ? { href: '/muro', label: 'Muro', Icon: Newspaper }
    : NAV[3];
  const items = [NAV[0], NAV[1], NAV[2], cuarto, mas];
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-gray-200 grid grid-cols-5 z-40 pb-[env(safe-area-inset-bottom)]" aria-label="Navegación principal">
      {items.map((item) => <NavLink key={item.href} {...item} variant="bottom" />)}
    </nav>
  );
}
