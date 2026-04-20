import { SectionHeading } from '../components/shared/SectionHeading'

const sections = [
  {
    title: 'What PropSight Stores',
    body: 'In local-only mode, saved market IDs are stored in browser localStorage. In API-backed mode, saved market IDs are stored in SQLite under a demo user identifier.',
  },
  {
    title: 'What PropSight Does Not Store',
    body: 'This portfolio version does not collect passwords, payment details, uploaded documents, private property records, or personally identifying account profiles.',
  },
  {
    title: 'Backend Demo User',
    body: 'The current API uses an X-PropSight-User header with a default demo-user value. This is a development placeholder, not production authentication.',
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
        description="PropSight currently focuses on public market data and a demo watchlist, not personal financial profiles."
      />

      <section className="grid border-t border-l border-white/10 md:grid-cols-2">
        {sections.map(({ title, body }) => (
          <article key={title} className="border-r border-b border-white/10 bg-black p-6">
            <h2 className="font-heading text-2xl font-semibold text-white">
              {title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-500">{body}</p>
          </article>
        ))}
      </section>

      <section className="border border-white/10 bg-black p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
          Production Note
        </p>
        <p className="mt-3 max-w-4xl text-sm leading-relaxed text-zinc-500">
          Before adding real user accounts, PropSight should add authenticated
          sessions, authorization checks, account deletion, rate limits, and a
          formal privacy policy reviewed for the deployment region.
        </p>
      </section>
    </div>
  )
}
