import { Calculator, Gauge, LineChart, Search, Target, TrendingUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SectionHeading } from '../components/shared/SectionHeading'
import { marketsApi } from '../services/marketsApi'
import type { BacktestSummary } from '../types/market'
import { percent } from '../utils/formatters'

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
    body: 'The forecast is intentionally simple: the average of the last three monthly changes, carried forward at full strength for home values and half strength for rents.',
    bullets: [
      'Half strength for rents was chosen by backtesting on 2019-2023 data, where the full-strength trend overshot because rents turn with the seasons; it was then checked on 2024-2026 data the choice never saw.',
      'Rental vacancy and rent burden stay at their current Census values.',
      'Every forecast is measured against a naive "no change" forecast; the results are below.',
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

      <ForecastAccuracy />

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

const METRIC_LABELS = { homeValue: 'Home value', rent: 'Rent' } as const

const ForecastAccuracy = () => {
  const [backtest, setBacktest] = useState<BacktestSummary | null>(null)

  useEffect(() => {
    let cancelled = false

    marketsApi
      .getForecastAccuracy()
      .then((result) => {
        if (!cancelled) setBacktest(result)
      })
      // No backtest yet, or offline: the section simply stays hidden.
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [])

  if (!backtest) return null

  const share = (value: number | null) => (value == null ? '-' : `${Math.round(value * 100)}%`)
  const error = (value: number | null) => (value == null ? '-' : percent(value, 2))

  return (
    <section className="border border-white/10 bg-black p-5 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
        Forecast Accuracy
      </p>
      <h2 className="mt-2 font-heading text-2xl font-semibold text-white">
        How far off the forecast has been
      </h2>
      <p className="mt-3 max-w-4xl text-sm leading-relaxed text-zinc-500">
        For each of {backtest.markets} markets and every month from{' '}
        {backtest.start} to {backtest.end}, the forecast was made from only the data
        available at the time and compared with what Zillow later reported. Error is
        the average absolute percentage miss; lower is better. Forecasts made from{' '}
        {backtest.outOfSampleStart} on were never used to choose the method, so they
        are the fairest test.
      </p>

      <div className="thin-scrollbar mt-5 max-w-full overflow-x-auto">
        <table className="min-w-[720px] text-left text-sm text-zinc-300">
          <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-3 py-3">Forecast</th>
              <th className="px-3 py-3">Error</th>
              <th className="px-3 py-3">"No change" error</th>
              <th className="px-3 py-3">Closer than "no change"</th>
              <th className="px-3 py-3">Error since {backtest.outOfSampleStart.slice(0, 4)}</th>
              <th className="px-3 py-3">"No change" since {backtest.outOfSampleStart.slice(0, 4)}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10 font-mono">
            {(['homeValue', 'rent'] as const).flatMap((metric) =>
              (['1', '2', '3'] as const).map((horizon) => {
                const { all, outOfSample } = backtest.metrics[metric][horizon]

                return (
                  <tr key={`${metric}-${horizon}`}>
                    <td className="px-3 py-2.5 font-sans text-white">
                      {METRIC_LABELS[metric]}, {horizon} month{horizon === '1' ? '' : 's'} ahead
                    </td>
                    <td className="px-3 py-2.5">{error(all.mape)}</td>
                    <td className="px-3 py-2.5 text-zinc-500">{error(all.naiveMape)}</td>
                    <td className="px-3 py-2.5">{share(all.beatsNaiveShare)}</td>
                    <td className="px-3 py-2.5">{error(outOfSample.mape)}</td>
                    <td className="px-3 py-2.5 text-zinc-500">{error(outOfSample.naiveMape)}</td>
                  </tr>
                )
              }),
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-4 max-w-4xl text-xs leading-relaxed text-zinc-600">
        Based on {backtest.metrics.homeValue['3'].all.cases.toLocaleString()} home-value
        and {backtest.metrics.rent['3'].all.cases.toLocaleString()} rent forecasts at 3
        months. Since 2024, rents have been about as well predicted by assuming no
        change; a seasonal method looked better on recent data but was not adopted,
        because it was not the best on the data used to choose.
      </p>
    </section>
  )
}
