import { SectionHeading } from '../components/shared/SectionHeading'

const sections = [
  {
    title: 'What PropSight Stores',
    body: 'Guest watchlists are stored in browser localStorage. API-backed accounts store a name, email address, password hash, session-token hash, and saved market IDs in SQLite.',
  },
  {
    title: 'What PropSight Does Not Store',
    body: 'PropSight does not store raw passwords or raw session tokens. This portfolio version does not collect payment details, uploaded documents, private property records, or personal financial profiles.',
  },
  {
    title: 'Account Sessions',
    body: 'The browser stores the active bearer token locally so the user can remain signed in. The backend stores only its SHA-256 hash and checks authorization before accessing account watchlists.',
  },
  {
    title: 'External Data Sources',
    body: 'Future ingestion adapters may call public APIs such as Census ACS or HUD FMR when configured with optional API keys or tokens. Those credentials should remain in local environment variables.',
  },
]

export const PrivacyPolicyPage = () => {
  return (
    <div className="space-y-8">
      <SectionHeading
        eyebrow="Privacy"
        title="A simple privacy model for a portfolio-stage analytics app"
        description="PropSight focuses on public market data, lightweight accounts, and saved-market research rather than personal financial profiles."
      />

      <section className="grid border-t border-l border-white/10 md:grid-cols-2">
        {sections.map(({ title, body }) => (
          <article key={title} className="border-r border-b border-white/10 bg-black p-5 sm:p-6">
            <h2 className="font-heading text-2xl font-semibold text-white">
              {title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-500">{body}</p>
          </article>
        ))}
      </section>

      <section className="border border-white/10 bg-black p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
          Production Note
        </p>
        <p className="mt-3 max-w-4xl text-sm leading-relaxed text-zinc-500">
          Before public production deployment, PropSight should add email
          verification, password recovery, account deletion, rate limiting,
          deployment-grade secret management, and a formal privacy policy
          reviewed for the deployment region.
        </p>
      </section>
    </div>
  )
}
