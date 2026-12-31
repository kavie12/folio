import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BookmarkIcon, ClockIcon, PlayIcon, SearchIcon, SparkleIcon } from './icons';
import { Logo } from './Logo';
import { UserMenu } from './UserMenu';

const NAV = [
  { to: '/', label: 'Search', end: true, Icon: SearchIcon },
  { to: '/watchlist', label: 'Watchlist', end: false, Icon: BookmarkIcon },
  { to: '/up-next', label: 'Up next', end: false, Icon: PlayIcon },
  { to: '/catch-up', label: 'Catch up', end: false, Icon: SparkleIcon },
  { to: '/history', label: 'History', end: false, Icon: ClockIcon },
] as const;

const pill = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-ink text-paper' : 'text-mute hover:bg-mist hover:text-ink'}`;

const tab = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-[3.5rem] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
    isActive ? 'text-accent' : 'text-mute active:text-ink'
  }`;

export function Layout() {
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link to="/" aria-label="Folio home"><Logo size={30} /></Link>
            {/* Tablet and desktop: links in the header. */}
            <nav className="hidden gap-1 sm:flex" aria-label="Main">
              {NAV.map(({ to, label, end }) => (
                <NavLink key={to} to={to} end={end} className={pill}>{label}</NavLink>
              ))}
            </nav>
          </div>
          <UserMenu />
        </div>
      </header>

      {/* Keyed by route so each page fades in. Extra bottom space on phones clears the tab bar. */}
      <main key={pathname} className="mx-auto max-w-6xl animate-fade-up px-4 pb-28 pt-6 sm:pb-8 sm:pt-8">
        <Outlet />
      </main>

      {/* Phones: a tab bar at the bottom, within thumb reach. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {NAV.map(({ to, label, end, Icon }) => (
            <NavLink key={to} to={to} end={end} className={tab}>
              {({ isActive }) => (
                <>
                  <Icon size={22} {...(Icon === BookmarkIcon ? { filled: isActive } : {})} />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
