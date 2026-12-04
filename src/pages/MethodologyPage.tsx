/**
 * File: src/pages/MethodologyPage.tsx
 * Author: Asifur Rahman
 * Purpose: Methodology page: formulas, forecast accuracy and AI analyst evals.
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { DocPage, Formula, Note } from '../components/ui/DocPage'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { fmtDay, fmtPct } from '../lib/format'
import { agentApi, type AgentEvals } from '../services/agentApi'
import { marketsApi } from '../services/marketsApi'
import type { BacktestSummary } from '../types/market'

const METRIC_LABELS = { homeValue: 'Home value', rent: 'Rent' } as const

export const MethodologyPage = () => {
  useDocumentTitle('Methodology')
  const [backtest, setBacktest] = useState<BacktestSummary | null>(null)
  const [evals, setEvals] = useState<AgentEvals | null>(null)

  useEffect(() => {
    let cancelled = false
    marketsApi
      .getForecastAccuracy()
      .then((result) => {
        if (!cancelled) setBacktest(result)
      })
      // No backtest yet, or offline: the accuracy section says so.
      .catch(() => undefined)
    agentApi
      .getEvals()
      .then((result) => {
        if (!cancelled) setEvals(result)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <DocPage
      eyebrow="Resources · DOC-02"
      title="Methodology"
      lede="Readable formulas, directional signals and auditable assumptions. PropSight makes housing-market analysis understandable before it gets sophisticated."
      sections={[
        {
          id: 'search',
          title: 'Market search',
          content: (
            <>
              <p>Search ranks markets by matches across city, state, metro, county and ZIP samples. “Austin, TX” and “Austin TX” match the same way.</p>
              <ul>
                <li>Exact and partial city matches carry the most weight.</li>
                <li>Metro and county matches help broader searches find nearby markets.</li>
                <li>Results with equal scores are ordered by population.</li>
              </ul>
            </>
          ),
        },
        {
          id: 'yield',
          title: 'Yield signal',
          content: (
            <>
              <p>The rent-to-price ratio estimates a year of rent as a share of the home’s value: a quick gross-yield screen.</p>
              <Formula label="Rent-to-price" formula="typical monthly rent × 12 ÷ typical home value" example="$2,272 × 12 ÷ $336,918 = 8.1% (Chicago)" />
              <p>Higher values can mean stronger rental income for the price. It is not a cap rate: it leaves out taxes, insurance, vacancy and upkeep, which the calculator and Deal Finder include.</p>
            </>
          ),
        },
        {
          id: 'pressure',
          title: 'Rent-to-income & rental vacancy',
          content: (
            <>
              <p>Both come from the U.S. Census American Community Survey (ACS).</p>
              <ul>
                <li>
                  <strong>Rent-to-income:</strong> median gross rent (rent plus utilities) as a percentage of renter household income (table B25071). Above 30% is
                  considered cost-burdened, so a city above 30% means its median renter household is burdened. This is
                  not the share of renters who are burdened, a different Census measure.
                </li>
                <li>
                  <strong>Rental vacancy:</strong> homes vacant and for rent, divided by all rental homes (occupied, for rent, or rented
                  but not yet occupied).
                </li>
                <li>
                  <strong>Which survey:</strong> rent-to-income and property tax use the latest 1-year survey where it covers the city
                  (populations of 65,000+), else the 5-year survey. Vacancy uses the 5-year survey for every city, so all cities are
                  compared on the same basis.
                </li>
              </ul>
              <Note>Each figure on a market page shows its source and the survey year or years it describes.</Note>
            </>
          ),
        },
        {
          id: 'deals',
          title: 'Deal finder',
          content: (
            <>
              <p>
                Each city is modelled as buying its typical home (Zillow ZHVI) and renting it at the typical rent (Zillow ZORI) on a
                30-year fixed loan, with the same formulas as the investment calculator.
              </p>
              <ul>
                <li>Mortgage rate: the latest Freddie Mac 30-year average, unless you enter your own.</li>
                <li>
                  Vacancy and property tax: the city’s own Census rental vacancy and effective tax rate (median taxes paid ÷ median home
                  value). A national default is used, and flagged with an asterisk, only where a city lacks data.
                </li>
                <li>Insurance is 0.5% of price per year and maintenance 8% of rent. Cash needed is the down payment only.</li>
                <li>Typical rent covers all rentals, apartments included, so a house may rent for more. Treat results as a screen.</li>
              </ul>
            </>
          ),
        },
        {
          id: 'calculator',
          title: 'Investment calculator',
          content: (
            <>
              <Formula
                label="Monthly cash flow"
                formula="rent × (1 − vacancy − maintenance) − tax ÷ 12 − insurance ÷ 12 − mortgage payment"
              />
              <Formula label="Cap rate" formula="annual net operating income ÷ purchase price" />
              <Formula label="Cash-on-cash return" formula="annual cash flow ÷ down payment" />
              <Formula label="Break-even rent" formula="(mortgage + tax ÷ 12 + insurance ÷ 12) ÷ (1 − vacancy − maintenance)" />
              <p>Estimates before income tax, closing costs and appreciation.</p>
            </>
          ),
        },
        {
          id: 'forecast',
          title: 'Forecast baseline',
          content: (
            <>
              <p>
                The forecast is deliberately simple: the average of the last three monthly changes, carried forward at full strength for
                home values and half strength for rents.
              </p>
              <ul>
                <li>
                  Half strength for rents was chosen by backtesting on 2019–2023 data, where the full trend overshot because rents turn
                  with the seasons. It was then checked on 2024–2026 data the choice never saw.
                </li>
                <li>Every forecast is measured against a naive “no change” forecast; the results follow.</li>
              </ul>
            </>
          ),
        },
        {
          id: 'accuracy',
          title: 'Forecast accuracy',
          content: backtest ? <AccuracyTable backtest={backtest} /> : <p>The accuracy table appears here once a backtest has run.</p>,
        },
        {
          id: 'analyst',
          title: 'AI analyst',
          content: (
            <>
              <p>
                <Link to="/ask">Ask PropSight</Link> uses Claude with a set of data tools: search and rank markets, read a market,
                compare, run the Deal Finder or a scenario, check the forecast and its accuracy, the mortgage rate and data freshness.
              </p>
              <ul>
                <li>Every number in an answer must come from a tool result, cited with its source and date.</li>
                <li>Each lookup is shown as it runs, so you can see where a figure came from.</li>
                <li>An answer may use at most 12 lookups; then the analyst must answer with what it has.</li>
              </ul>
            </>
          ),
        },
        {
          id: 'evals',
          title: 'AI analyst evals',
          content: evals ? <EvalsReport evals={evals} /> : <p>The latest eval results appear here once a run has been saved.</p>,
        },
        {
          id: 'interpretation',
          title: 'Interpretation rule',
          content: (
            <Note>
              PropSight’s signals speed up comparison; they don’t replace due diligence. Strong yield, fast appreciation or low vacancy
              can still be offset by taxes, insurance, financing costs, repairs, regulation, neighbourhood risk or the property itself.
            </Note>
          ),
        },
      ]}
    />
  )
}

function AccuracyTable({ backtest }: { backtest: BacktestSummary }) {
  const share = (value: number | null) => (value == null ? 'n/a' : `${Math.round(value * 100)}%`)
  const error = (value: number | null) => (value == null ? 'n/a' : fmtPct(value, 2))
  const since = backtest.outOfSampleStart.slice(0, 4)

  return (
    <>
      <p>
        For each of {backtest.markets} markets and every month from {backtest.start} to {backtest.end}, the forecast was made from
        only the data available at the time and compared with what Zillow later reported. Error is the average absolute percentage
        miss (MAPE); lower is better. Forecasts from {backtest.outOfSampleStart} on were never used to choose the method, so they are
        the fairest test.
      </p>
      <div className="thin-scrollbar mb-4 max-w-full overflow-x-auto border border-ps-ink">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead className="ps-mono bg-ps-ink text-[11px] uppercase tracking-[0.08em] text-ps-dark-text">
            <tr>
              <th className="px-3 py-2.5 font-medium">Forecast</th>
              <th className="px-3 py-2.5 font-medium">Error</th>
              <th className="px-3 py-2.5 font-medium">“No change”</th>
              <th className="px-3 py-2.5 font-medium">Beats “no change”</th>
              <th className="px-3 py-2.5 font-medium">Error since {since}</th>
              <th className="px-3 py-2.5 font-medium">“No change” since {since}</th>
            </tr>
          </thead>
          <tbody className="ps-mono">
            {(['homeValue', 'rent'] as const).flatMap((metric) =>
              (['1', '2', '3'] as const).map((horizon) => {
                const { all, outOfSample } = backtest.metrics[metric][horizon]
                return (
                  <tr key={`${metric}-${horizon}`} className="border-b border-ps-line last:border-b-0">
                    <td className="ps-sans px-3 py-2.5 text-ps-ink">
                      {METRIC_LABELS[metric]}, {horizon} month{horizon === '1' ? '' : 's'} ahead
                    </td>
                    <td className="px-3 py-2.5 text-ps-ink">{error(all.mape)}</td>
                    <td className="px-3 py-2.5">{error(all.naiveMape)}</td>
                    <td className="px-3 py-2.5">{share(all.beatsNaiveShare)}</td>
                    <td className="px-3 py-2.5 text-ps-ink">{error(outOfSample.mape)}</td>
                    <td className="px-3 py-2.5">{error(outOfSample.naiveMape)}</td>
                  </tr>
                )
              }),
            )}
          </tbody>
        </table>
      </div>
      <p className="text-[15px]">
        Based on {backtest.metrics.homeValue['3'].all.cases.toLocaleString()} home-value and{' '}
        {backtest.metrics.rent['3'].all.cases.toLocaleString()} rent forecasts at 3 months. Since 2024, rents have been about as well
        predicted by assuming no change; a seasonal method looked better on recent data but was not adopted, because it was not the best
        on the data used to choose.
      </p>
    </>
  )
}

function EvalsReport({ evals }: { evals: AgentEvals }) {
  return (
    <>
      <p>
        A suite of {evals.cases} questions is asked of the live analyst and each answer is graded by code, not by another model.
        Expected values are read from the database at run time, so the suite stays valid after every weekly refresh. Checks
        include: the right figure appears (within rounding), its source is named, at least one data lookup was made, every
        date cited appears in the data, a follow-up keeps the source, and trick questions are declined without invented figures.
      </p>
      <dl className="mb-5 grid max-w-none grid-cols-2 border border-ps-ink bg-ps-surface sm:grid-cols-4">
        {[
          { label: 'Passed', value: `${evals.passed}/${evals.cases}`, accent: true },
          { label: 'Pass rate', value: `${Math.round(evals.passRate * 100)}%` },
          { label: 'Run cost', value: `$${evals.costUsd.toFixed(3)}` },
          { label: 'Last run', value: fmtDay(evals.ranAt) },
        ].map((item, index) => (
          <div
            key={item.label}
            className={`px-4 py-3.5 ${index % 2 === 1 ? 'border-l border-ps-line' : ''} ${index >= 2 ? 'border-t border-ps-line sm:border-t-0 sm:border-l' : ''} ${item.accent ? 'bg-ps-ink text-white' : ''}`}
          >
            <dt className={`ps-mono text-[11px] uppercase tracking-[0.1em] ${item.accent ? 'text-[#B5B3AD]' : 'text-ps-muted'}`}>{item.label}</dt>
            <dd className={`ps-mono text-[24px] ${item.accent ? 'text-ps-accent' : 'text-ps-ink'}`}>{item.value}</dd>
          </div>
        ))}
      </dl>
      <div className="thin-scrollbar relative mb-4 max-w-full overflow-x-auto border border-ps-ink">
        <table className="w-full min-w-[620px] border-collapse text-left text-sm">
          <thead className="ps-mono bg-ps-ink text-[11px] uppercase tracking-[0.08em] text-ps-dark-text">
            <tr>
              <th className="px-3 py-2.5 font-medium">Question</th>
              <th className="px-3 py-2.5 font-medium">Type</th>
              <th className="px-3 py-2.5 text-right font-medium">Checks</th>
              <th className="px-3 py-2.5 text-right font-medium">Result</th>
            </tr>
          </thead>
          <tbody>
            {evals.results.map((result) => (
              <tr key={result.id} className="border-b border-ps-line last:border-b-0">
                <td className="px-3 py-2.5 text-ps-ink">{result.question}</td>
                <td className="ps-mono px-3 py-2.5 text-xs uppercase text-ps-muted">{result.category}</td>
                <td className="ps-mono px-3 py-2.5 text-right" title={result.checks.join(', ')}>
                  {result.checks.length}
                </td>
                <td className={`ps-mono px-3 py-2.5 text-right font-medium ${result.passed ? 'text-ps-pos' : 'text-ps-neg'}`}>
                  {result.passed ? 'PASS' : 'FAIL'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[15px]">
        Model: <span className="ps-mono">{evals.model}</span>. Source:{' '}
        <a href="https://github.com/asifrahman2003/PropSight/blob/main/backend/evals.py" target="_blank" rel="noreferrer">
          backend/evals.py
        </a>
        .
      </p>
    </>
  )
}
