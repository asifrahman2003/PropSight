import { Calculator, Gauge, LineChart, Search, TrendingUp } from 'lucide-react'
import { SectionHeading } from '../components/shared/SectionHeading'

const methodologySections = [
  {
    title: 'Market Search',
    icon: Search,
    body: 'Search ranks markets by matches across city, state, metro, county, ZIP samples, and combined city-state labels.',
    bullets: [
      'Exact and partial city matches receive the strongest weight.',
      'Metro, county, and ZIP matches help broader searches find nearby markets.',
      'The API returns matched fields so the command palette can explain why a result appeared.',
    ],
  },
  {
    title: 'Yield Signal',
    icon: TrendingUp,
    body: 'Rent-to-price ratio estimates annualized rent as a share of home value.',
    bullets: [
      'Formula: typical monthly rent times 12 divided by typical home value.',
      'Higher values can indicate stronger gross rental yield potential.',
      'This is not the same as net cap rate because it does not include expenses.',
    ],
  },
  {
    title: 'Affordability Pressure',
    icon: Gauge,
    body: 'Affordability is treated as a directional pressure score where lower values suggest greater buyer stress.',
    bullets: [
      'The demo score is seeded today and designed to be replaced by Census income and housing-cost data.',
      'Future versions can blend income, home value, mortgage rates, taxes, and rent burden.',
      'The map layer labels low affordability as cautionary pressure.',
    ],
  },
  {
    title: 'Forecast Baseline',
    icon: LineChart,
    body: 'The current forecast is intentionally simple: a three-month moving-average delta projected forward.',
    bullets: [
      'The model uses recent trend deltas from the market history.',
      'It projects home value, rent, vacancy, and affordability for the selected horizon.',
      'This is a baseline, not machine learning yet, which makes it easier to audit.',
    ],
  },
  {
    title: 'Investment Calculator',
    icon: Calculator,
    body: 'The calculator estimates property-level cash flow from common investor assumptions.',
    bullets: [
      'Monthly cash flow subtracts debt service, taxes, insurance, vacancy, and maintenance from rent.',
      'Cap rate estimates annual net operating income divided by purchase price.',
      'Cash-on-cash return estimates annual pre-tax cash flow divided by cash invested.',
    ],
  },
]

export const MethodologyPage = () => {
  return (
    <div className="space-y-8">
      <SectionHeading
        eyebrow="Methodology"
        title="Readable formulas, directional signals, and auditable assumptions"
        description="PropSight is designed to make housing-market analysis understandable before it gets sophisticated."
      />

      <section className="grid border-t border-l border-white/10 md:grid-cols-2">
        {methodologySections.map(({ title, icon: Icon, body, bullets }) => (
          <article key={title} className="border-r border-b border-white/10 bg-black p-5 sm:p-6">
            <Icon className="h-5 w-5 text-zinc-500" />
            <h2 className="mt-5 font-heading text-2xl font-semibold text-white">
              {title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-500">{body}</p>
            <div className="mt-5 space-y-3">
              {bullets.map((bullet) => (
                <p
                  key={bullet}
                  className="border-l border-white/10 pl-4 text-sm leading-relaxed text-zinc-400"
                >
                  {bullet}
                </p>
              ))}
            </div>
          </article>
        ))}
      </section>

      <section className="border border-white/10 bg-black p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
          Interpretation Rule
        </p>
        <p className="mt-3 max-w-4xl text-sm leading-relaxed text-zinc-500">
          PropSight labels are meant to accelerate comparison, not replace due
          diligence. Strong yield, fast appreciation, or low vacancy can still be
          offset by taxes, insurance, financing costs, repairs, regulation,
          neighborhood-level risk, or poor property selection.
        </p>
      </section>
    </div>
  )
}
