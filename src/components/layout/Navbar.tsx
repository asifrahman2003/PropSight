import {
  BookmarkCheck,
  Calculator,
  Compass,
  Map,
  Scale,
  Sparkles,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'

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
  return (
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

        <div className="hidden items-center gap-2 md:flex">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="inline-flex h-9 items-center gap-2 rounded-[6px] border border-white/15 px-3 text-sm font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/5"
          >
            <Sparkles className="h-4 w-4" />
            Ask PropSight
          </button>
          <NavLink
            to="/dashboard"
            className="inline-flex h-9 items-center rounded-[6px] bg-white px-3 text-sm font-medium text-black transition hover:bg-zinc-200"
          >
            Watchlist
          </NavLink>
        </div>
      </div>
      <nav className="thin-scrollbar mx-auto flex h-11 w-full max-w-[1232px] items-center gap-1 overflow-x-auto border-x border-t border-white/10 px-3 lg:hidden">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="inline-flex shrink-0 items-center gap-2 rounded-[6px] border border-white/10 px-3 py-1.5 text-sm font-medium text-zinc-300 transition hover:bg-white/5 hover:text-white"
        >
          <Sparkles className="h-4 w-4" />
          Search
        </button>
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              [
                'inline-flex shrink-0 items-center gap-2 rounded-[6px] px-3 py-1.5 text-sm font-medium transition',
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
    </header>
  )
}
