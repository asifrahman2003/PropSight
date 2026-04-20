import { Database, FileDown, Landmark, LineChart, MapPinned } from 'lucide-react'
import { SectionHeading } from '../components/shared/SectionHeading'

const sourceCards = [
  {
    title: 'Current Demo Seed',
    status: 'Active',
    icon: Database,
    body: 'Four hand-seeded markets power the default demo experience while the public-data ingestion pipeline is being connected.',
    details: ['Phoenix, AZ', 'Tucson, AZ', 'Dallas, TX', 'Atlanta, GA'],
  },
  {
    title: 'Zillow Research',
    status: 'Adapter scaffolded',
    icon: FileDown,
    body: 'The backend can parse Zillow-style wide CSV exports into a source_observations staging table for home value and rent trend work.',
    details: ['ZHVI-style home value history', 'ZORI-style rent history', 'Monthly market observations'],
  },
  {
    title: 'Census ACS',
    status: 'Adapter scaffolded',
    icon: Landmark,
    body: 'The Census adapter is ready for place-level population, income, housing occupancy, and affordability enrichment.',
    details: ['Population', 'Median household income', 'Owner/renter occupancy'],
  },
  {
    title: 'HUD FMR',
    status: 'Adapter scaffolded',
    icon: MapPinned,
    body: 'HUD Fair Market Rent can be used as a rent benchmark where direct observed-rent coverage is thin.',
    details: ['ZIP-level rent benchmark', 'Annual FMR snapshots', 'Token-based API access'],
  },
]

const pipelineSteps = [
  'Download or fetch source data from public housing/economic datasets.',
  'Load raw observations into SQLite staging tables without overwriting curated market records.',
  'Normalize regions, dates, source labels, and metric names.',
  'Transform source observations into dashboard-ready market trends.',
  'Expose transformed records through the same Flask API contract the React app already consumes.',
]

export const DataSourcesPage = () => {
  return (
    <div className="space-y-8">
      <SectionHeading
        eyebrow="Data Sources"
        title="How PropSight moves from demo data to real market intelligence"
        description="The product currently ships with curated seed markets, plus a backend ingestion foundation for public housing and economic datasets."
      />

      <section className="grid border-t border-l border-white/10 md:grid-cols-2">
        {sourceCards.map(({ title, status, icon: Icon, body, details }) => (
          <article key={title} className="border-r border-b border-white/10 bg-black p-6">
            <div className="flex items-start justify-between gap-4">
              <Icon className="h-5 w-5 text-zinc-500" />
              <span className="rounded-full border border-white/10 px-2.5 py-1 text-xs font-medium text-zinc-400">
                {status}
              </span>
            </div>
            <h2 className="mt-5 font-heading text-2xl font-semibold text-white">
              {title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-500">{body}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {details.map((detail) => (
                <span
                  key={detail}
                  className="rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-400"
                >
                  {detail}
                </span>
              ))}
            </div>
          </article>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <article className="border border-white/10 bg-black p-6">
          <LineChart className="h-5 w-5 text-zinc-500" />
          <h2 className="mt-5 font-heading text-2xl font-semibold text-white">
            Current API Contract
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-500">
            The frontend is already built around a backend contract, so replacing
            seed markets with real observations does not require rewriting the UI.
          </p>
          <div className="mt-5 grid gap-2 font-mono text-xs text-zinc-400">
            {['/markets?q=&limit=', '/market/:id', '/compare', '/insights', '/forecast', '/saved-markets'].map(
              (endpoint) => (
                <span key={endpoint} className="border border-white/10 px-3 py-2">
                  {endpoint}
                </span>
              ),
            )}
          </div>
        </article>

        <article className="border border-white/10 bg-black p-6">
          <h2 className="font-heading text-2xl font-semibold text-white">
            Ingestion Pipeline
          </h2>
          <div className="mt-5 divide-y divide-white/10 border border-white/10">
            {pipelineSteps.map((step, index) => (
              <div key={step} className="grid grid-cols-[auto_1fr] gap-4 p-4">
                <span className="font-mono text-xs text-zinc-600">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <p className="text-sm leading-relaxed text-zinc-400">{step}</p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="border border-white/10 bg-black p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
          Transparency Note
        </p>
        <p className="mt-3 max-w-4xl text-sm leading-relaxed text-zinc-500">
          PropSight should always show source labels and methodology notes near
          market metrics. Real estate data is delayed, revised, geographically
          inconsistent, and sometimes sparse, so the interface treats signals as
          directional intelligence rather than financial advice.
        </p>
      </section>
    </div>
  )
}
