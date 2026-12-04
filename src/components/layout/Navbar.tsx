/**
 * File: src/components/layout/Navbar.tsx
 * Author: Asifur Rahman
 * Purpose: Site header: rate ticker, navigation, search, Ask PropSight, account and the mobile menu.
 */

import { LogOut, Menu, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../../context/auth'
import { METRIC_COUNT } from '../../data/metrics'
import { useSiteStats } from '../../hooks/useSiteStats'
import { RELEASE } from '../../data/site'
import { fmtDay } from '../../lib/format'
import { ScrollProgress } from './ScrollProgress'

const NAV_LINKS = [
  { to: '/explore', label: 'Explore' },
  { to: '/compare', label: 'Compare' },
  { to: '/map', label: 'Map' },
  { to: '/deals', label: 'Deals' },
  { to: '/calculator', label: 'Calculator' },
  { to: '/dashboard', label: 'Saved' },
]

/**
 * The PropSight mark: a roofline over three rising bars, a home drawn as a
 * chart. `dark` is the version for the dark footer and menus.
 */
export function Logo({ dark = false, size = 28 }: { dark?: boolean; size?: number }) {
  const tile = dark ? '#ECEBE7' : '#141414'
  const bars = dark ? '#141414' : '#ECEBE7'
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" fill={tile} />
      <path d="M6 13L14 6l8 7" fill="none" stroke="#FF5A1F" strokeWidth="2.4" strokeLinecap="square" />
      <rect x="7.5" y="18.5" width="3.4" height="4.5" fill={bars} />
      <rect x="12.3" y="15.5" width="3.4" height="7.5" fill={bars} />
      <rect x="17.1" y="14" width="3.4" height="9" fill={bars} />
    </svg>
  )
}

export function AskMark({ size = 16 }: { size?: number }) {
  return (
    <svg className="ps-ask-mark" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#FF5A1F" strokeWidth="2" aria-hidden="true">
      <path d="M12 3v5M12 16v5M3 12h5M16 12h5" />
    </svg>
  )
}

/** Small "AI" label next to Ask PropSight; follows the text colour on light or dark buttons. */
export function AiTag() {
  return (
    <span className="ps-mono border border-current px-1 py-0.5 text-[10px] font-medium leading-none tracking-[0.1em] opacity-80">
      AI
    </span>
  )
}

const Dot = () => <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-ps-accent" />

export function Navbar({ onOpenSearch }: { onOpenSearch: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { user, logout } = useAuth()
  const stats = useSiteStats()

  // Lock page scroll and close on Escape while the mobile menu is open.
  useEffect(() => {
    if (!menuOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  return (
    <header className="ps-sans sticky top-0 z-40 w-full border-b border-ps-ink bg-ps-surface text-ps-ink">
      {/* Ticker strip */}
      <div className="ps-mono h-8 bg-ps-ink text-[11px] uppercase tracking-[0.1em] text-ps-dark-text">
        <div className="mx-auto flex h-8 max-w-[1360px] items-center justify-between gap-6 px-5 md:px-10">
          <div className="flex items-center gap-5 overflow-hidden whitespace-nowrap">
            {stats.mortgageRate != null ? (
              <span className="flex items-center gap-2">
                <Dot />
                30-yr fixed {stats.mortgageRate.toFixed(2)}%
              </span>
            ) : (
              <span className="text-ps-dark-muted">U.S. housing market intelligence</span>
            )}
            {stats.rateObservedAt ? (
              <span className="hidden text-ps-dark-muted sm:inline">
                Week of {fmtDay(stats.rateObservedAt)} · Freddie Mac PMMS
              </span>
            ) : null}
          </div>
          <div className="hidden gap-5 whitespace-nowrap text-ps-dark-muted lg:flex">
            {stats.marketCount != null ? <span>{stats.marketCount} markets</span> : null}
            <span>{METRIC_COUNT} metrics</span>
            <span>
              {RELEASE.stage} · {RELEASE.version}
            </span>
          </div>
        </div>
      </div>

      {/* Main bar */}
      <nav aria-label="Primary" className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-6 pl-5 pr-3 md:px-10">
        <div className="flex h-16 items-center gap-6 xl:gap-10">
          <Link to="/" aria-label="PropSight home" className="ps-focus flex items-center gap-2.5">
            <Logo />
            <span className="text-[19px] font-semibold tracking-[-0.02em]">PropSight</span>
            <span className="ps-mono border border-ps-ink px-1.5 py-0.5 text-[10px] font-medium uppercase leading-none tracking-[0.1em]">
              Beta
            </span>
          </Link>

          <div className="hidden h-16 lg:flex">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  [
                    'ps-focus flex h-16 items-center px-2.5 text-sm transition-colors xl:px-3.5',
                    isActive
                      ? 'font-semibold text-ps-ink shadow-[inset_0_-3px_0_var(--ps-accent)]'
                      : 'font-medium text-ps-muted hover:text-ps-ink',
                  ].join(' ')
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSearch}
            className="ps-focus hidden h-10 w-[220px] items-center gap-2.5 border border-ps-line-strong bg-ps-field pl-3 pr-2.5 text-sm text-ps-muted hover:border-ps-ink xl:flex"
          >
            <Search size={16} aria-hidden="true" />
            <span className="flex-1 text-left">Search markets</span>
            <kbd className="ps-mono border border-ps-line-strong px-1.5 py-0.5 text-[11px]">⌘K</kbd>
          </button>
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search markets"
            className="ps-focus flex h-11 w-11 items-center justify-center xl:hidden"
          >
            <Search size={20} aria-hidden="true" />
          </button>
          <NavLink
            to="/ask"
            className={({ isActive }) =>
              `ps-focus hidden h-10 items-center gap-2 whitespace-nowrap border border-ps-ink px-3.5 text-sm font-medium md:flex ${
                isActive ? 'bg-ps-ink text-white' : 'ps-sweep'
              }`
            }
          >
            <AskMark />
            Ask PropSight
            <AiTag />
          </NavLink>
          {user ? (
            <div className="hidden items-center gap-1 sm:flex">
              <span className="ps-mono max-w-[140px] truncate px-2 text-xs uppercase tracking-[0.08em] text-ps-muted">
                {user.name.split(' ')[0]}
              </span>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                title="Sign out"
                className="ps-focus flex h-10 w-10 items-center justify-center border border-ps-line-strong hover:border-ps-ink"
              >
                <LogOut size={16} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="ps-focus hidden h-10 items-center whitespace-nowrap bg-ps-ink px-[18px] text-sm font-semibold text-white ps-sweep-dark sm:flex"
            >
              Sign in
            </Link>
          )}
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-controls="ps-mobile-menu"
            onClick={() => setMenuOpen(true)}
            className="ps-focus flex h-11 w-11 items-center justify-center border border-ps-ink lg:hidden"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        </div>
      </nav>

      <ScrollProgress />

      {menuOpen ? (
        <MobileMenu
          onClose={() => setMenuOpen(false)}
          onOpenSearch={onOpenSearch}
          marketCount={stats.marketCount}
          userName={user?.name ?? null}
          onSignOut={() => void logout()}
        />
      ) : null}
    </header>
  )
}

function MobileMenu({
  onClose,
  onOpenSearch,
  marketCount,
  userName,
  onSignOut,
}: {
  onClose: () => void
  onOpenSearch: () => void
  marketCount: number | null
  userName: string | null
  onSignOut: () => void
}) {
  return (
    <div
      id="ps-mobile-menu"
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
      className="ps-sans fixed inset-0 z-50 flex flex-col bg-ps-ink text-ps-dark-text lg:hidden"
    >
      <div className="flex h-[60px] items-center justify-between border-b border-ps-dark-line pl-4 pr-2">
        <span className="flex items-center gap-2">
          <Logo dark />
          <span className="text-lg font-semibold tracking-[-0.02em] text-white">PropSight</span>
        </span>
        <button
          type="button"
          aria-label="Close menu"
          onClick={onClose}
          className="ps-focus flex h-11 w-11 items-center justify-center border border-ps-dark-text"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          onClose()
          onOpenSearch()
        }}
        className="ps-focus mx-4 mb-2 mt-4 flex h-[52px] items-center gap-2.5 border border-ps-muted bg-[#232322] px-3.5 text-base text-[#B5B3AD]"
      >
        <Search size={18} aria-hidden="true" />
        Search markets
      </button>

      <nav aria-label="Primary mobile" className="flex flex-col overflow-y-auto px-4">
        {NAV_LINKS.map((link, index) => (
          <NavLink
            key={link.to}
            to={link.to}
            // Closing on click (not on route change) also closes the menu when
            // the current page's link is tapped again.
            onClick={onClose}
            className={({ isActive }) =>
              [
                'ps-focus flex h-[60px] items-center gap-4 border-b border-ps-dark-line',
                isActive ? 'text-white' : 'text-ps-dark-text',
              ].join(' ')
            }
          >
            {({ isActive }) => (
              <>
                <span className={`ps-mono w-[22px] text-xs ${isActive ? 'text-ps-accent' : 'text-ps-dark-muted'}`}>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className={`flex-1 text-[26px] tracking-[-0.02em] ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {link.label}
                </span>
                {isActive ? <span aria-hidden="true" className="h-2 w-2 bg-ps-accent" /> : null}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-2.5 p-4">
        <Link
          to="/ask"
          onClick={onClose}
          className="ps-focus flex h-[52px] items-center justify-center gap-2 border border-ps-dark-text text-base font-medium"
        >
          <AskMark />
          Ask PropSight
          <AiTag />
        </Link>
        {userName ? (
          <button
            type="button"
            onClick={() => {
              onClose()
              onSignOut()
            }}
            className="ps-focus flex h-[52px] items-center justify-center gap-2 border border-ps-dark-line text-base"
          >
            <LogOut size={18} aria-hidden="true" />
            Sign out ({userName.split(' ')[0]})
          </button>
        ) : (
          <Link
            to="/login"
            onClick={onClose}
            className="ps-focus ps-sweep-accent flex h-[52px] items-center justify-center bg-ps-accent text-base font-semibold text-ps-ink"
          >
            Sign in
          </Link>
        )}
        <div className="ps-mono flex justify-between pt-2.5 text-[11px] uppercase tracking-[0.08em] text-ps-dark-muted">
          <span>
            {marketCount != null ? `${marketCount} markets · ` : ''}
            {METRIC_COUNT} metrics
          </span>
          <span>
            {RELEASE.stage} · {RELEASE.version}
          </span>
        </div>
      </div>
    </div>
  )
}
