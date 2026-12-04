import { Calculator, Gauge, LineChart, Search, Target, TrendingUp } from 'lucide-react'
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
    title: 'Rent Burden & Rental Vacancy',
    icon: Gauge,
    body: 'Both come from the U.S. Census American Community Survey (ACS) 5-year estimates for each city.',
    bullets: [
      'Rent burden: median gross rent as a percentage of renter household income (Census table B25071). Above 30% is considered rent-burdened.',
      'Rental vacancy: vacant units for rent divided by renter-occupied, for-rent, and rented-but-unoccupied units.',
      'ACS values describe a five-year window, so they are shown as a current snapshot rather than a monthly trend.',
    ],
  },
  {
    title: 'Deal Finder',
    icon: Target,
    body: 'Each city is modeled as buying its typical home (Zillow ZHVI) and renting it at the typical rent (Zillow ZORI) with a 30-year fixed loan, using the same formulas as the investment calculator.',
    bullets: [
      "Mortgage rate: the latest Freddie Mac 30-year average via FRED unless you enter your own.",
      "Vacancy and property tax are the city's own Census ACS rental vacancy rate and effective tax rate (median taxes paid / median home value); a national default is used and flagged only when a city lacks data.",
      'Insurance is 0.5% of price per year and maintenance 8% of rent; cash needed is the down payment only, without closing costs.',
      'Typical rent covers all rentals, including apartments, so a house may rent for more. Treat results as a screen, not an appraisal.',
    ],
  },
  {
    title: 'Forecast Baseline',
    icon: LineChart,
    body: 'The current forecast is intentionally simple: a three-month moving-average delta projected forward.',
    bullets: [
      'The model uses recent trend deltas from the market history.',
      'It projects home value and rent; rental vacancy and rent burden stay at their current Census values.',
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
