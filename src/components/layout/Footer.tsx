/**
 * File: src/components/layout/Footer.tsx
 * Author: Asifur Rahman
 * Purpose: Site footer: product, resources and legal links, release, credits and disclaimer.
 */

import { Link, useLocation } from 'react-router-dom'
import { useSiteStats } from '../../hooks/useSiteStats'
import { fmtDay } from '../../lib/format'
import { DISCLAIMER, RELEASE } from '../../data/site'
import { Logo } from './Navbar'

const SOURCE_CODE_URL = 'https://github.com/asifrahman2003/PropSight'
const AUTHOR = 'Asifur Rahman'
const AUTHOR_GITHUB_URL = 'https://github.com/asifrahman2003'
/** The author's name links here. */
const PORTFOLIO_URL: string | null = 'https://iamasiff.com'

const COLUMNS: { title: string; links: { label: string; to: string; external?: boolean }[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'Explore markets', to: '/explore' },
      { label: 'Compare', to: '/compare' },
      { label: 'Deal finder', to: '/deals' },
      { label: 'Calculator', to: '/calculator' },
      { label: 'Map', to: '/map' },
      { label: 'Ask PropSight', to: '/ask' },
      { label: 'Saved markets', to: '/dashboard' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Data sources', to: '/data-sources' },
      { label: 'Methodology', to: '/methodology' },
      { label: 'Source code (GitHub)\u00a0↗', to: SOURCE_CODE_URL, external: true },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy policy', to: '/privacy' },
      { label: 'Terms of service', to: '/terms' },
    ],
  },
]

export function Footer() {
  const stats = useSiteStats()
  const { pathname } = useLocation()
  // A link to the page you're on doesn't navigate; take the reader to its top instead.
  const toTopIfHere = (to: string) => () => {
    if (to === pathname) window.scrollTo({ top: 0 })
  }
  const linkClass = 'ps-focus text-[15px] text-ps-dark-text transition-colors hover:text-white hover:underline underline-offset-4'

  return (
    <footer className="ps-sans w-full overflow-hidden bg-ps-ink pb-4 text-ps-dark-text">
      <div className="mx-auto flex max-w-[1360px] flex-col px-6 pt-14 md:px-10">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 border-b border-ps-dark-line pb-12 md:grid-cols-3 lg:flex lg:flex-nowrap lg:gap-12">
          <div className="col-span-2 flex min-w-0 flex-col gap-[18px] md:col-span-3 lg:flex-[2_1_320px]">
            <Link to="/" aria-label="PropSight home" className="ps-focus flex items-center gap-2.5 text-white">
              <Logo dark />
              <span className="text-[19px] font-semibold tracking-[-0.02em]">PropSight</span>
            </Link>
            <p className="max-w-[340px] text-[15px] leading-relaxed text-[#B5B3AD]">
              Housing market intelligence for investors and renters.{' '}
              {stats.marketCount ? `${stats.marketCount} U.S. cities, built` : 'Built'} on public data from Zillow, the U.S. Census Bureau and Freddie Mac, refreshed weekly.
            </p>
            {stats.mortgageRate != null ? (
              <div className="ps-mono flex items-center gap-2.5 text-xs uppercase tracking-[0.08em] text-[#B5B3AD]">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ps-accent" />
                30-yr fixed {stats.mortgageRate.toFixed(2)}%
                {stats.rateObservedAt ? ` · week of ${fmtDay(stats.rateObservedAt)}` : ''}
              </div>
            ) : null}
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title} className={`flex min-w-0 flex-col gap-3.5 lg:flex-[1_1_160px] ${column.title === 'Product' ? 'row-span-2 md:row-span-1' : ''}`}>
              <span className="ps-mono text-xs uppercase tracking-[0.12em] text-ps-dark-muted">{column.title}</span>
              {column.links.map((link) =>
                link.external ? (
                  <a key={link.label} href={link.to} target="_blank" rel="noreferrer" className={linkClass}>
                    {link.label}
                  </a>
                ) : (
                  <Link key={link.label} to={link.to} onClick={toTopIfHere(link.to)} className={linkClass}>
                    {link.label}
                  </Link>
                ),
              )}
            </nav>
          ))}
        </div>

        <div className="ps-mono flex flex-col gap-2 py-5 text-xs leading-relaxed text-ps-dark-muted md:flex-row md:flex-wrap md:justify-between md:gap-3">
          <span className="flex flex-col gap-1 md:block">
            <span>
              © {new Date().getFullYear()} PropSight · {RELEASE.version} {RELEASE.stage.toLowerCase()}
            </span>
            <span className="hidden md:inline"> · </span>
            <span>
            Designed and built by{' '}
            <a href={PORTFOLIO_URL ?? AUTHOR_GITHUB_URL} target="_blank" rel="noreferrer" className="ps-focus whitespace-nowrap text-ps-dark-text underline underline-offset-2 hover:text-white">
              {AUTHOR}
            </a>
            </span>
          </span>
          <span>
            {DISCLAIMER} ·{' '}
            <a href={SOURCE_CODE_URL} target="_blank" rel="noreferrer" className="ps-focus whitespace-nowrap underline underline-offset-2 hover:text-white">
              View source on GitHub
            </a>
          </span>
        </div>

        {/* Decorative oversized wordmark */}
        <div
          aria-hidden="true"
          className="-mb-[0.1em] -ml-[0.04em] select-none whitespace-nowrap text-[clamp(120px,30vw,168px)] font-bold leading-[0.8] tracking-[-0.06em] text-[#232322] md:text-[clamp(120px,14vw,168px)]"
        >
          PropSight
        </div>
      </div>
    </footer>
  )
}
