import { NavLink, Link } from 'react-router-dom'

const navLinks = [
  { to: '/explore', label: 'Explore Markets' },
  { to: '/compare', label: 'Compare' },
  { to: '/calculator', label: 'Calculator' },
  { to: '/map', label: 'Map' },
  { to: '/dashboard', label: 'Saved Markets' },
]

const resourceLinks = [
  { to: '/data-sources', label: 'Data Sources' },
  { to: '/methodology', label: 'Methodology' },
]

const legalLinks = [
  { to: '/privacy', label: 'Privacy Policy' },
  { to: '/terms', label: 'Terms of Service' },
]

export const Footer = () => {
  return (
    <footer className="border-t border-white/10 bg-black">
      <div className="mx-auto w-full max-w-308 border-x border-white/10">
        <div className="grid gap-8 border-b border-white/10 px-4 py-10 md:grid-cols-4 md:px-6">
          <div className="mb-8 md:mb-0">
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

        <div className="flex flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-zinc-600 md:flex-row md:px-6">
          <p>© {new Date().getFullYear()} PropSight. All rights reserved.</p>
          <p>Data is for informational purposes only. Not financial advice.</p>
        </div>
      </div>
    </footer>
  )
}
