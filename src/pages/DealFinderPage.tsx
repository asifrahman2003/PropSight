/**
 * File: src/pages/DealFinderPage.tsx
 * Author: Asifur Rahman
 * Purpose: Deal Finder page: rank cities by rental return at today's mortgage rate.
 */

import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChartHeader } from '../components/charts/ChartParts'
import { MortgageRateHistoryChart } from '../components/charts/HistoryCharts'
import { ErrorState } from '../components/shared/AsyncState'
import { Field, PageHeader } from '../components/ui/primitives'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { fmtDay, fmtPct, fmtUSD } from '../lib/format'
import { dealsApi } from '../services/dealsApi'
import type { Deal, DealSearch, DealSort, DealsResponse } from '../types/deals'
import { calculatorLink } from '../utils/calculatorLink'

const SORT_OPTIONS: Array<{ value: DealSort; label: string }> = [
  { value: 'cashOnCash', label: 'Cash-on-cash return' },
  { value: 'cashFlow', label: 'Monthly cash flow' },
  { value: 'capRate', label: 'Cap rate' },
]

// Form fields mirror the URL, so a search can be shared or bookmarked.
type FormState = {
  maxPrice: string
  downPaymentPercent: string
  mortgageRate: string
  minCashOnCash: string
  state: string
  sort: DealSort
}

// Missing params fall back to defaults (20% down, rank by cash-on-cash). An
// unknown sort value in a hand-edited URL is ignored rather than sent on.
const readForm = (params: URLSearchParams): FormState => ({
  maxPrice: params.get('maxPrice') ?? '',
  downPaymentPercent: params.get('downPaymentPercent') ?? '20',
  mortgageRate: params.get('mortgageRate') ?? '',
  minCashOnCash: params.get('minCashOnCash') ?? '',
  state: params.get('state') ?? '',
  sort: (SORT_OPTIONS.some((option) => option.value === params.get('sort')) ? params.get('sort') : 'cashOnCash') as DealSort,
})

// Converts form strings to the API query. Blank or unparseable numbers
// become undefined so the API applies its own default (for the mortgage
// rate, today's 30-year average). "$" and "," are stripped first.
// Percent fields are whole percents (6.5 means 6.5%).
const toSearch = (form: FormState): DealSearch => {
  const number = (value: string) =>
    value.trim() === '' || !Number.isFinite(Number(value.replace(/[$,]/g, ''))) ? undefined : Number(value.replace(/[$,]/g, ''))

  return {
    maxPrice: number(form.maxPrice),
    downPaymentPercent: number(form.downPaymentPercent),
    mortgageRate: number(form.mortgageRate),
    minCashOnCash: number(form.minCashOnCash),
    state: form.state.trim().toUpperCase() || undefined,
    sort: form.sort,
    limit: 50,
  }
}

const signedUSD = (value: number) => `${value < 0 ? '−' : '+'}${fmtUSD(Math.abs(value))}`

const inputClass =
  'ps-focus ps-sans h-12 w-full border border-ps-line-strong bg-ps-field px-3 text-base text-ps-ink focus:border-ps-ink'
// No px-* here: it would compete with pr-10, which leaves room for the chevron.
const selectClass =
  'ps-focus ps-sans h-12 w-full border border-ps-line-strong bg-ps-field pl-3 pr-10 text-base text-ps-ink focus:border-ps-ink'

export const DealFinderPage = () => {
  useDocumentTitle('Deal finder')
  const [searchParams, setSearchParams] = useSearchParams()
  const [form, setForm] = useState<FormState>(() => readForm(searchParams))
  const [response, setResponse] = useState<DealsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  // The URL is the source of truth for the last submitted search. Using its
  // string form as the dependency re-runs the search only when it changes.
  const searchKey = searchParams.toString()

  // Run the search for the current URL. The cancelled flag stops an older,
  // slower response from replacing the results of a newer search.
  useEffect(() => {
    let cancelled = false

    dealsApi
      .findDeals(toSearch(readForm(new URLSearchParams(searchKey))))
      .then((next) => {
        if (cancelled) return
        setResponse(next)
        setError(null)
      })
      .catch((requestError: unknown) => {
        if (cancelled) return
        setResponse(null)
        setError(requestError instanceof Error ? requestError.message : 'Unable to find deals.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [searchKey, reloadKey])

  // Submitting only writes the form to the URL (dropping blank fields); the
  // effect above then performs the request.
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const params = new URLSearchParams()

    for (const [key, value] of Object.entries(form)) {
      if (String(value).trim() !== '') params.set(key, String(value).trim())
    }

    setLoading(true)
    setSearchParams(params)
  }

  const update = (key: keyof FormState) => (value: string) => setForm((current) => ({ ...current, [key]: value }))
  // Read from the URL, not the form, so the heading matches the results shown
  // even while the user edits the form.
  const sortLabel = SORT_OPTIONS.find((option) => option.value === readForm(searchParams).sort)?.label ?? ''

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        eyebrow="Deal finder"
        title="Which cities cash-flow at today’s rates?"
        lede="Each city is modelled as buying its typical home and renting it at the typical rent, using that city’s real rental vacancy and property tax rates."
      />

      {/* 01 Assumptions */}
      <form onSubmit={submit} className="border border-ps-ink bg-ps-surface">
        <div className="ps-mono flex gap-3 border-b border-ps-ink px-5 py-3.5 text-xs uppercase tracking-[0.12em]">
          <span className="text-ps-accent">01</span>
          <span>Assumptions</span>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field id="max-price" label="Max home price" prefix="$" inputMode="numeric" placeholder="Any" value={form.maxPrice} onChange={update('maxPrice')} />
          <Field id="down" label="Down payment" suffix="%" value={form.downPaymentPercent} onChange={update('downPaymentPercent')} />
          <Field id="rate" label="Mortgage rate" suffix="%" placeholder="Today’s average" value={form.mortgageRate} onChange={update('mortgageRate')} />
          <Field id="min-coc" label="Min cash-on-cash" suffix="%" placeholder="Any" value={form.minCashOnCash} onChange={update('minCashOnCash')} />
          <div className="flex flex-col gap-2">
            <label htmlFor="state" className="text-[13px] font-medium text-ps-ink-2">
              State
            </label>
            <input
              id="state"
              maxLength={2}
              placeholder="All states (e.g. OH)"
              value={form.state}
              onChange={(event) => update('state')(event.target.value.toUpperCase())}
              className={`${inputClass} ps-mono placeholder:text-ps-muted`}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="sort" className="text-[13px] font-medium text-ps-ink-2">
              Rank by
            </label>
            <select id="sort" className={selectClass} value={form.sort} onChange={(event) => update('sort')(event.target.value)}>
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ps-line px-5 py-3.5">
          <span className="ps-mono text-xs text-ps-muted">Rate empty → uses today’s 30-yr average</span>
          <button
            type="submit"
            className="ps-focus flex h-12 items-center gap-2 border border-ps-ink bg-ps-accent px-6 font-semibold text-ps-ink ps-sweep-accent"
          >
            Find deals <span className="ps-arrow" aria-hidden="true">→</span>
          </button>
        </div>
      </form>

      {/* 02 Financing context */}
      <section className="border border-ps-ink bg-ps-surface">
        <ChartHeader eyebrow="02 · Financing context" title="30-year mortgage rate history" />
        <MortgageRateHistoryChart embedded />
      </section>

      {/* 03 Results */}
      {error ? <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} /> : null}

      {!error ? (
        <section className="border border-ps-ink bg-ps-surface">
          <div className="ps-mono flex flex-wrap items-center justify-between gap-3 bg-ps-ink px-5 py-3.5 text-xs uppercase tracking-[0.12em] text-ps-dark-text">
            <span>03 · Results · ranked by {sortLabel.toLowerCase()}</span>
            <span className="text-ps-dark-muted">{loading || !response ? '… markets' : `${response.matches} markets`}</span>
          </div>

          {loading || !response ? (
            <div aria-busy="true" aria-label="Modelling every market">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} aria-hidden="true" className="flex items-center gap-6 border-b border-ps-line px-5 py-4">
                  <span className="h-2.5 w-6 animate-pulse bg-ps-track" />
                  <span className="h-2.5 w-1/4 animate-pulse bg-ps-track" />
                  <span className="ml-auto h-2.5 w-1/3 animate-pulse bg-ps-track" />
                </div>
              ))}
            </div>
          ) : (
            <>
              <p className="border-b border-ps-line px-5 py-4 text-[15px] leading-relaxed text-ps-ink-2">
                <span className="font-semibold text-ps-ink">
                  {response.cashFlowPositive} of {response.marketsConsidered}
                </span>{' '}
                markets cash-flow with {response.assumptions.down_payment_percent}% down at{' '}
                <span className="ps-mono">{fmtPct(response.assumptions.mortgage_rate_percent, 2)}</span> (
                {/* Reformat the ISO date inside the rate source label for display. */}
                {response.assumptions.mortgageRateSource.replace(/\d{4}-\d{2}-\d{2}/, (day) => fmtDay(day))}). Showing{' '}
                {response.deals.length} of {response.matches} matches.
              </p>
              {response.deals.length === 0 ? (
                <p className="px-5 py-10 text-center text-ps-ink-2">
                  No markets match. Try a higher max price, a larger down payment, or a lower minimum return.
                </p>
              ) : (
                <div className="thin-scrollbar relative overflow-x-auto">
                  <table className="w-full min-w-[1040px] border-collapse text-[15px]">
                    <thead>
                      <tr className="ps-mono border-b border-ps-ink text-left text-[11px] uppercase tracking-[0.1em] text-ps-muted">
                        <th scope="col" className="w-14 px-5 py-3 font-medium">Rank</th>
                        <th scope="col" className="px-3 py-3 font-medium">Market</th>
                        <th scope="col" className="px-3 py-3 text-right font-medium">Home price</th>
                        <th scope="col" className="px-3 py-3 text-right font-medium">Rent</th>
                        <th scope="col" className="px-3 py-3 text-right font-medium">Cash flow / mo</th>
                        <th scope="col" className="px-3 py-3 text-right font-medium">Cap rate</th>
                        <th scope="col" className="px-3 py-3 text-right font-medium">Cash-on-cash</th>
                        <th scope="col" className="px-3 py-3 font-medium">Why</th>
                        <th scope="col" className="px-5 py-3">
                          <span className="ps-sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {response.deals.map((deal, index) => (
                        <DealRow key={deal.marketId} deal={deal} rank={index + 1} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="border-t border-ps-line px-5 py-4 text-[13px] leading-relaxed text-ps-muted">
                Positive cash flow is green; negative is red. Assumptions: a 30-year fixed loan; insurance{' '}
                {response.assumptions.insurance_percent}% of price per year; maintenance {response.assumptions.maintenance_percent}% of
                rent. Rental vacancy and property tax are each city’s own Census ACS figures; an asterisk (*) marks a national
                default where a city lacks data. Typical rent covers all rentals, including apartments, so a house may rent for
                more. Cash needed is the down payment only (no closing costs). A screen for further research, not investment advice.
              </p>
            </>
          )}
        </section>
      ) : null}
    </div>
  )
}

function DealRow({ deal, rank }: { deal: Deal; rank: number }) {
  const { inputs, results } = deal
  // The API lists inputs it filled with a national default because the city
  // had no Census figure; those get an asterisk.
  const estimated = (key: 'vacancyPercent' | 'propertyTaxRate') => (deal.estimatedInputs.includes(key) ? '*' : '')

  return (
    <tr className="border-b border-ps-line align-top last:border-b-0">
      <td className="ps-mono px-5 py-4 text-ps-muted">{String(rank).padStart(2, '0')}</td>
      <td className="px-3 py-4">
        <Link to={`/market/${deal.marketId}`} className="ps-focus font-semibold hover:underline">
          {deal.city}, {deal.state}
        </Link>
        <p className="ps-mono mt-1 text-xs text-ps-muted">
          Vacancy {fmtPct(inputs.vacancyPercent)}
          {estimated('vacancyPercent')} · Tax {fmtPct(inputs.propertyTaxRate, 2)}
          {estimated('propertyTaxRate')}
        </p>
      </td>
      <td className="ps-mono px-3 py-4 text-right">{fmtUSD(inputs.purchasePrice)}</td>
      <td className="ps-mono px-3 py-4 text-right">{fmtUSD(inputs.rentMonthly)}</td>
      <td className={`ps-mono px-3 py-4 text-right font-semibold ${results.monthlyCashFlow >= 0 ? 'text-ps-pos' : 'text-ps-neg'}`}>
        {signedUSD(results.monthlyCashFlow)}
      </td>
      <td className="ps-mono px-3 py-4 text-right">{fmtPct(results.capRate)}</td>
      <td className={`ps-mono px-3 py-4 text-right ${results.cashOnCashReturn < 0 ? 'text-ps-neg' : ''}`}>{fmtPct(results.cashOnCashReturn)}</td>
      <td className="px-3 py-4">
        <div className="flex max-w-[260px] flex-wrap gap-1.5">
          {deal.highlights.map((note) => (
            <span
              key={note.text}
              className={`ps-mono border bg-ps-field px-2 py-0.5 text-[11px] ${note.tone === 'positive' ? 'border-ps-pos text-ps-pos' : 'border-ps-neg text-ps-neg'}`}
            >
              {note.text}
            </span>
          ))}
        </div>
      </td>
      <td className="whitespace-nowrap px-5 py-4 text-right">
        {/* Hand the exact modelled inputs to the calculator so the user can tweak them. */}
        <Link
          to={calculatorLink(
            {
              purchasePrice: inputs.purchasePrice,
              expectedRentMonthly: inputs.rentMonthly,
              downPaymentPercent: inputs.downPaymentPercent,
              mortgageRatePercent: inputs.mortgageRatePercent,
              propertyTaxAnnual: inputs.propertyTaxAnnual,
              insuranceAnnual: inputs.insuranceAnnual,
              maintenancePercent: inputs.maintenancePercent,
              vacancyPercent: inputs.vacancyPercent,
            },
            `${deal.city}, ${deal.state}`,
          )}
          className="ps-focus text-sm font-medium underline underline-offset-4"
        >
          Open in calculator <span className="ps-arrow" aria-hidden="true">→</span>
        </Link>
      </td>
    </tr>
  )
}
