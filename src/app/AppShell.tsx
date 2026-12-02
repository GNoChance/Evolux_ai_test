import { useEffect, useState, type ButtonHTMLAttributes } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { deconnecter, estConnecte } from './session';
import { CalendarCheck, CalendarDays, ChartColumnBig, ClipboardCheck, ConciergeBell, House, LogOut, Package, Truck, type LucideIcon } from 'lucide-react';
import { cn, Logo } from '@/design/ui';
import { ETABLISSEMENT } from '@/data/seed';
import { Notifications } from '@/pwa/Notifications';
import { AlerteReservations } from '@/features/reservations/AlerteReservations';
import { services } from '@/data/services';
import { useData } from '@/data/useData';

export const NAVIGATION: Array<{ to: string; label: string; court: string; icone: LucideIcon }> = [
  { to: '/', label: 'Accueil', court: 'Accueil', icone: House },
  { to: '/service', label: 'Service', court: 'Service', icone: ConciergeBell },
  { to: '/stock', label: 'Stock', court: 'Stock', icone: Package },
  { to: '/reception', label: 'Réception', court: 'Réception', icone: Truck },
  { to: '/planning', label: 'Planning & pointage', court: 'Planning', icone: CalendarDays },
  { to: '/reservations', label: 'Réservations', court: 'Résas', icone: CalendarCheck },
  { to: '/haccp', label: 'HACCP', court: 'HACCP', icone: ClipboardCheck },
  { to: '/chiffres', label: 'Chiffres', court: 'Chiffres', icone: ChartColumnBig },
];

function useEnLigne() {
  const [enLigne, setEnLigne] = useState(() => navigator.onLine);
  useEffect(() => {
    const maj = () => setEnLigne(navigator.onLine);
    window.addEventListener('online', maj);
    window.addEventListener('offline', maj);
    return () => {
      window.removeEventListener('online', maj);
      window.removeEventListener('offline', maj);
    };
  }, []);
  return enLigne;
}

function Etablissement() {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-field bg-prune text-sm font-semibold text-white">{ETABLISSEMENT.initiales}</span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-craie">{ETABLISSEMENT.nom}</p>
        <p className="truncate text-xs text-muted">Appareil de la cuisine</p>
      </div>
    </div>
  );
}

function Sidebar({ enLigne }: { enLigne: boolean }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col border-r border-line bg-surface px-3 pb-4 pt-4 desk:flex">
      <div className="px-2 pb-6">
        <Etablissement />
      </div>
      <nav aria-label="Navigation principale" className="flex flex-col gap-0.5">
        {NAVIGATION.map(({ to, label, icone: Icone }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'relative flex h-10 items-center gap-3 rounded-field px-3 text-[0.9375rem] transition-colors',
                isActive ? 'bg-prune-soft font-semibold text-prune before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-prune' : 'font-medium text-muted hover:bg-craie/5 hover:text-craie',
              )
            }
          >
            <Icone className="size-[18px]" aria-hidden />
            {label}
            {to === '/reservations' && <Pastille />}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto space-y-2 border-t border-line pt-3">
        <p className="flex h-9 items-center gap-2 px-3 text-sm text-muted">
          <span aria-hidden className={cn('size-2 rounded-full', enLigne ? 'bg-olive' : 'bg-orange')} />
          {enLigne ? 'En ligne' : 'Hors ligne : tes saisies sont gardées'}
        </p>
        <NavLink to="/" className="flex h-10 w-full items-center justify-center gap-2 rounded-field bg-surface text-sm font-semibold text-craie shadow-card ring-1 ring-inset ring-line-strong hover:bg-creme">
          <House className="size-4" aria-hidden />
          Accueil
        </NavLink>
        <BoutonDeconnexion className="flex h-10 w-full items-center justify-center gap-2 rounded-field bg-surface text-sm font-semibold text-craie shadow-card ring-1 ring-inset ring-line-strong hover:bg-creme">
          <LogOut className="size-4" aria-hidden />
          Déconnexion
        </BoutonDeconnexion>
        <p className="px-3 pt-2"><Logo className="text-sm text-muted" /></p>
      </div>
    </aside>
  );
}

/** Sur téléphone, 7 onglets ne tiennent pas à 375 px : l'accueil passe par la barre du haut. */
function BarreBas() {
  return (
    <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-safe backdrop-blur desk:hidden">
      <ul className="mx-auto flex max-w-xl justify-around">
        {NAVIGATION.filter((n) => n.to !== '/').map(({ to, court, icone: Icone }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) => cn('relative flex h-14 flex-col items-center justify-center gap-0.5 text-xs transition-colors', isActive ? 'font-semibold text-prune' : 'font-medium text-muted')}
            >
              {({ isActive }) => (
                <>
                  <span className={cn('absolute inset-x-1/4 top-0 h-0.5 rounded-full bg-prune transition-opacity', isActive ? 'opacity-100' : 'opacity-0')} aria-hidden />
                  <span className="relative">
                    <Icone className="size-5" aria-hidden />
                    {to === '/reservations' && <Pastille petite />}
                  </span>
                  {court}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function BarreHaut({ enLigne }: { enLigne: boolean }) {
  const { pathname } = useLocation();
  const page = ['/bar', '/cuisine'].includes(pathname) ? (pathname === '/bar' ? 'Bar' : 'Cuisine') : (NAVIGATION.find((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)))?.label ?? 'Evolux');
  return (
    <div className="sticky top-0 z-20 -mx-4 mb-5 flex h-[calc(env(safe-area-inset-top)+52px)] items-center justify-between gap-3 border-b border-line bg-surface/92 px-4 pt-[env(safe-area-inset-top)] backdrop-blur desk:hidden">
      <NavLink to="/" aria-label={pathname === '/' ? undefined : `${page}, retour à l'accueil`} className="flex min-w-0 items-center gap-2">
        {pathname !== '/' && <House className="size-4 shrink-0 text-muted" aria-hidden />}
        <span className="min-w-0">
          <span className="block truncate font-semibold leading-tight text-craie">{page}</span>
          <span className="block truncate text-xs text-muted">{ETABLISSEMENT.nom}</span>
        </span>
      </NavLink>
      <div className="flex shrink-0 items-center gap-1">
        <span role="status" aria-label={enLigne ? 'En ligne' : 'Hors ligne : tes saisies sont gardées sur cet appareil'} className={cn('size-2.5 rounded-full', enLigne ? 'bg-olive' : 'bg-orange')} />
        <BoutonDeconnexion aria-label="Se déconnecter" className="-mr-2 ml-2 inline-flex size-10 items-center justify-center rounded-field text-muted hover:bg-craie/5">
          <LogOut className="size-5" aria-hidden />
        </BoutonDeconnexion>
      </div>
    </div>
  );
}

function BoutonDeconnexion({ children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      {...rest}
      onClick={() => {
        deconnecter();
        navigate('/connexion', { replace: true });
      }}
    >
      {children}
    </button>
  );
}

export function AppShell() {
  const enLigne = useEnLigne();
  if (!estConnecte()) return <Navigate to="/connexion" replace />;
  return (
    <div className="min-h-dvh">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-field focus:bg-craie focus:px-4 focus:py-2 focus:text-white">
        Aller au contenu
      </a>
      <Sidebar enLigne={enLigne} />
      <main id="contenu" className="px-4 pb-[calc(env(safe-area-inset-bottom)+96px)] desk:ml-[240px] desk:px-10 desk:pb-16 desk:pt-10">
        <div className="mx-auto max-w-6xl">
          <BarreHaut enLigne={enLigne} />
          <Outlet />
        </div>
      </main>
      <BarreBas />
      <Notifications />
      <AlerteReservations />
    </div>
  );
}

/** Nombre de réservations en ligne pas encore vues par l'équipe (comme la pastille du logiciel Evolux-AI). */
function Pastille({ petite }: { petite?: boolean }) {
  const { data: n } = useData(() => services.reservations.nombreNonVues(), []);
  if (!n) return null;
  const texte = n > 9 ? '9+' : String(n);
  return (
    <span
      aria-label={`${n} nouvelle${n > 1 ? 's' : ''} réservation${n > 1 ? 's' : ''}`}
      className={cn(
        'tabular inline-flex min-w-5 items-center justify-center rounded-full bg-prune px-1.5 text-[0.6875rem] font-semibold leading-5 text-white',
        petite ? 'absolute -right-3 -top-1.5 h-4 min-w-4 px-1 text-[0.625rem] leading-4' : 'ml-auto',
      )}
    >
      {texte}
    </span>
  );
}
