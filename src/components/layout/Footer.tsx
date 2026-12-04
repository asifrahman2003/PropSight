import { NavLink, Link } from 'react-router-dom'

const navLinks = [
  { to: '/explore', label: 'Explore Markets' },
  { to: '/compare', label: 'Compare' },
  { to: '/deals', label: 'Deal Finder' },
  { to: '/calculator', label: 'Calculator' },
  { to: '/map', label: 'Map' },
  { to: '/dashboard', label: 'Saved Markets' },
]

const resourceLinks = [
  { to: '/data-sources', label: 'Data Sources' },
  { to: '/methodology', label: 'Methodology' },
]

const SOURCE_CODE_URL = 'https://github.com/asifrahman2003/PropSight'

const legalLinks = [
  { to: '/privacy', label: 'Privacy Policy' },
  { to: '/terms', label: 'Terms of Service' },
]

export const Footer = () => {
  return (
    <footer className="border-t border-white/10 bg-black pb-20 lg:pb-0">
      <div className="mx-auto w-full max-w-308 border-x border-white/10">
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 border-b border-white/10 px-4 py-8 sm:px-6 md:grid-cols-4 md:py-10">
          <div className="col-span-2 md:col-span-1">
            <Link to="/" className="inline-flex items-center gap-2 text-white">
              <span className="h-0 w-0 border-b-18 border-l-10 border-r-10 border-b-white border-l-transparent border-r-transparent" />
              <span className="font-heading text-lg font-semibold">PropSight</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-zinc-500">
              U.S. housing market intelligence — compare cities, track trends, and evaluate rental returns.
            </p>
          </div>

          <div>
            <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">
              Product
            </p>
            <ul className="space-y-2.5">
              {navLinks.map(({ to, label }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    className="text-sm text-zinc-400 transition hover:text-white"
                  >
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">
              Resources
            </p>
            <ul className="space-y-2.5">
              {resourceLinks.map(({ to, label }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    className="text-sm text-zinc-400 transition hover:text-white"
                  >
                    {label}
                  </NavLink>
                </li>
              ))}
              <li>
                <a
                  href={SOURCE_CODE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-zinc-400 transition hover:text-white"
                >
                  Source Code (GitHub) ↗
                </a>
              </li>
            </ul>
          </div>

          <div>
            <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">
              Legal
            </p>
            <ul className="space-y-2.5">
              {legalLinks.map(({ to, label }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    className="text-sm text-zinc-400 transition hover:text-white"
                  >
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-2 px-4 py-4 text-xs leading-relaxed text-zinc-600 sm:px-6 md:flex-row md:items-center">
          <p>© {new Date().getFullYear()} PropSight. All rights reserved.</p>
          <p>
            Informational only. Not financial advice. ·{' '}
            <a
              href={SOURCE_CODE_URL}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-zinc-300"
            >
              View source on GitHub
            </a>
          </p>
        </div>
      </div>
    </footer>
  )
}
