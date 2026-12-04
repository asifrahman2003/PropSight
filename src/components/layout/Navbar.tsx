import {
  BookmarkCheck,
  Calculator,
  CircleUserRound,
  Compass,
  LogOut,
  Map,
  Search,
  Scale,
  Sparkles,
  Target,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../../context/auth'

const links = [
  {
    to: '/explore',
    label: 'Explore',
    icon: Compass,
  },
  {
    to: '/compare',
    label: 'Compare',
    icon: Scale,
  },
  {
    to: '/map',
    label: 'Map',
    icon: Map,
  },
  {
    to: '/deals',
    label: 'Deals',
    icon: Target,
  },
  {
    to: '/calculator',
    label: 'Calculator',
    icon: Calculator,
  },
  {
    to: '/dashboard',
    label: 'Saved',
    icon: BookmarkCheck,
  },
]

type NavbarProps = {
  onOpenCommandPalette: () => void
}

export const Navbar = ({ onOpenCommandPalette }: NavbarProps) => {
  const { user, logout } = useAuth()

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-black/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-[1232px] items-center justify-between border-x border-white/10 px-4 md:px-6">
        <NavLink
          to="/"
          className="group inline-flex items-center gap-2 text-zinc-100 transition"
        >
          <span className="h-0 w-0 border-b-[18px] border-l-[10px] border-r-[10px] border-b-white border-l-transparent border-r-transparent" />
          <span className="font-heading text-lg font-semibold group-hover:text-white">
            PropSight
          </span>
        </NavLink>

        <nav className="hidden items-center gap-1 lg:flex">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                [
                  'inline-flex items-center gap-2 rounded-[6px] px-3 py-1.5 text-sm font-medium transition',
                  isActive
                    ? 'bg-white text-black'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-white',
                ].join(' ')
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-white/15 text-zinc-400 transition hover:border-white/25 hover:bg-white/5 hover:text-white"
            aria-label="Search markets (Cmd+K)"
            title="Search markets (⌘K)"
          >
            <Search className="h-4 w-4" />
          </button>
          <NavLink
            to="/ask"
            className={({ isActive }) =>
              [
                'inline-flex h-9 items-center gap-2 rounded-[6px] border px-3 text-sm font-medium transition',
                isActive
                  ? 'border-white bg-white text-black'
                  : 'border-white/15 text-zinc-200 hover:border-white/25 hover:bg-white/5',
              ].join(' ')
            }
          >
            <Sparkles className="h-4 w-4" />
            Ask PropSight
          </NavLink>
          {user ? (
            <>
              <NavLink
                to="/dashboard"
                className="inline-flex h-9 items-center rounded-[6px] bg-white px-3 text-sm font-medium text-black transition hover:bg-zinc-200"
              >
                {user.name.split(' ')[0]}'s watchlist
              </NavLink>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-white/15 text-zinc-400 transition hover:border-white/30 hover:text-white"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <NavLink
              to="/login"
              className="inline-flex h-9 items-center rounded-[6px] bg-white px-3 text-sm font-medium text-black transition hover:bg-zinc-200"
            >
              Sign in
            </NavLink>
          )}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <NavLink
            to="/ask"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-white/15 text-zinc-300 transition hover:border-white/30 hover:bg-white/5 hover:text-white"
            aria-label="Ask PropSight"
          >
            <Sparkles className="h-4 w-4" />
          </NavLink>
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-white/15 text-zinc-300 transition hover:border-white/30 hover:bg-white/5 hover:text-white"
            aria-label="Search markets"
          >
            <Search className="h-4 w-4" />
          </button>
          <NavLink
            to={user ? '/dashboard' : '/login'}
            className={({ isActive }) =>
              [
                'inline-flex h-11 w-11 items-center justify-center rounded-[6px] border transition',
                isActive
                  ? 'border-white bg-white text-black'
                  : 'border-white/15 text-zinc-300 hover:border-white/30 hover:bg-white/5 hover:text-white',
              ].join(' ')
            }
            aria-label={user ? 'Saved markets' : 'Sign in'}
          >
            {user ? (
              <BookmarkCheck className="h-4 w-4" />
            ) : (
              <CircleUserRound className="h-4 w-4" />
            )}
          </NavLink>
        </div>
        </div>
      </header>
      <nav className="mobile-safe-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 bg-black/95 px-1 pt-1 backdrop-blur-xl lg:hidden">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              [
                'flex min-h-14 flex-col items-center justify-center gap-1 rounded-[6px] px-1 text-[10px] font-medium transition',
                isActive
                  ? 'bg-white/10 text-white'
                  : 'text-zinc-500 hover:bg-white/5 hover:text-zinc-200',
              ].join(' ')
            }
          >
            <Icon className="h-[18px] w-[18px]" />
            {label}
          </NavLink>
        ))}
      </nav>
    </>
  )
}
