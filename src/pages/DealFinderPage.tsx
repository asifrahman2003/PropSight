import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MortgageRateHistoryChart } from '../components/charts/HistoryCharts'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { SectionHeading } from '../components/shared/SectionHeading'
import { dealsApi } from '../services/dealsApi'
import type { Deal, DealSearch, DealSort, DealsResponse } from '../types/deals'
import { calculatorLink } from '../utils/calculatorLink'
import { currency, percent } from '../utils/formatters'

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

const readForm = (params: URLSearchParams): FormState => ({
  maxPrice: params.get('maxPrice') ?? '',
  downPaymentPercent: params.get('downPaymentPercent') ?? '20',
  mortgageRate: params.get('mortgageRate') ?? '',
  minCashOnCash: params.get('minCashOnCash') ?? '',
  state: params.get('state') ?? '',
  sort: (SORT_OPTIONS.some((o) => o.value === params.get('sort'))
    ? params.get('sort')
    : 'cashOnCash') as DealSort,
})

const toSearch = (form: FormState): DealSearch => {
  const number = (value: string) =>
    value.trim() === '' || !Number.isFinite(Number(value)) ? undefined : Number(value)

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

const formatDate = (value: string) => {
  const match = value.match(/\d{4}-\d{2}-\d{2}/)

  return match
    ? value.replace(
        match[0],
        new Date(`${match[0]}T00:00:00`).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
      )
    : value
}

const signedCurrency = (value: number) =>
  `${value < 0 ? '−' : '+'}${currency(Math.abs(value))}`

const inputClass =
  'mt-1.5 h-10 w-full rounded-[6px] border border-white/15 bg-black px-3 font-mono text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none'

export const DealFinderPage = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const [form, setForm] = useState<FormState>(() => readForm(searchParams))
  const [response, setResponse] = useState<DealsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const searchKey = searchParams.toString()

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      setLoading(true)
      setError(null)

      try {
        const next = await dealsApi.findDeals(toSearch(readForm(new URLSearchParams(searchKey))))
        if (!cancelled) setResponse(next)
      } catch (requestError) {
        if (!cancelled) {
          setResponse(null)
          setError(
            requestError instanceof Error ? requestError.message : 'Unable to find deals.',
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [searchKey, reloadKey])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const params = new URLSearchParams()

    for (const [key, value] of Object.entries(form)) {
      if (String(value).trim() !== '') params.set(key, String(value).trim())
    }

    setSearchParams(params)
  }

  const update = (key: keyof FormState, value: string) =>
    setForm((current) => ({ ...current, [key]: value }))

  return (
    <div className="space-y-7">
      <SectionHeading
        eyebrow="Deal Finder"
        title="Which cities cash-flow at today's rates?"
        description="Each city is modeled as buying its typical home and renting it at the typical rent, using that city's real rental vacancy and property tax rates."
      />

      <form
        onSubmit={submit}
        className="grid gap-4 border border-white/10 bg-black p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-6"
      >
        <label className="text-xs text-zinc-500">
          Max home price
          <input
            className={inputClass}
            inputMode="numeric"
            placeholder="Any"
            value={form.maxPrice}
            onChange={(event) => update('maxPrice', event.target.value)}
          />
        </label>
        <label className="text-xs text-zinc-500">
          Down payment %
          <input
            className={inputClass}
            inputMode="decimal"
            value={form.downPaymentPercent}
            onChange={(event) => update('downPaymentPercent', event.target.value)}
          />
        </label>
        <label className="text-xs text-zinc-500">
          Mortgage rate %
          <input
            className={inputClass}
            inputMode="decimal"
            placeholder="Today's average"
            value={form.mortgageRate}
            onChange={(event) => update('mortgageRate', event.target.value)}
          />
        </label>
        <label className="text-xs text-zinc-500">
          Min cash-on-cash %
          <input
            className={inputClass}
            inputMode="decimal"
            placeholder="Any"
            value={form.minCashOnCash}
            onChange={(event) => update('minCashOnCash', event.target.value)}
          />
        </label>
        <label className="text-xs text-zinc-500">
          State
          <input
            className={inputClass}
            maxLength={2}
            placeholder="All"
            value={form.state}
            onChange={(event) => update('state', event.target.value.toUpperCase())}
          />
        </label>
        <label className="text-xs text-zinc-500">
          Rank by
          <select
            className={inputClass}
            value={form.sort}
            onChange={(event) => update('sort', event.target.value)}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="sm:col-span-2 lg:col-span-6">
          <button
            type="submit"
            className="h-10 rounded-[6px] bg-white px-5 text-sm font-semibold text-black transition hover:bg-zinc-200"
          >
            Find deals
          </button>
        </div>
      </form>

      <MortgageRateHistoryChart />

      {loading ? <LoadingState label="Modeling every market..." /> : null}

      {error ? (
        <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
      ) : null}

      {!loading && !error && response ? (
        <>
          <p className="text-sm leading-relaxed text-zinc-400">
            <span className="font-semibold text-white">
              {response.cashFlowPositive} of {response.marketsConsidered}
            </span>{' '}
            markets cash-flow with {response.assumptions.down_payment_percent}% down at{' '}
            {percent(response.assumptions.mortgage_rate_percent, 2)} (
            {formatDate(response.assumptions.mortgageRateSource)}). Showing{' '}
            {response.deals.length} of {response.matches} matches.
          </p>

          {response.deals.length === 0 ? (
            <div className="rounded-[8px] border border-dashed border-white/20 p-8 text-center text-sm text-zinc-400">
              No markets match. Try a higher max price, a larger down payment, or a
              lower minimum return.
            </div>
          ) : (
            <section className="thin-scrollbar max-w-full overflow-x-auto border border-white/10 bg-black">
              <table className="min-w-[980px] text-left text-sm text-zinc-300">
                <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-3 py-3">#</th>
                    <th className="px-3 py-3">Market</th>
                    <th className="px-3 py-3">Price</th>
                    <th className="px-3 py-3">Rent</th>
                    <th className="px-3 py-3">Cash flow / mo</th>
                    <th className="px-3 py-3">Cash-on-cash</th>
                    <th className="px-3 py-3">Cap rate</th>
                    <th className="px-3 py-3">Cash needed</th>
                    <th className="px-3 py-3">Why</th>
                    <th className="px-3 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {response.deals.map((deal, index) => (
                    <DealRow key={deal.marketId} deal={deal} rank={index + 1} />
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <p className="text-xs leading-relaxed text-zinc-600">
            Assumptions: 30-year fixed loan; insurance{' '}
            {response.assumptions.insurance_percent}% of price per year; maintenance{' '}
            {response.assumptions.maintenance_percent}% of rent. Rental vacancy and
            property tax are each city's own Census ACS figures; an asterisk (*)
            marks a national default where a city lacks data. Typical rent covers all
            rentals, including apartments, so a house may rent for more. Cash needed is
            the down payment only (no closing costs). A screen for further research,
            not investment advice.
          </p>
        </>
      ) : null}
    </div>
  )
}

const DealRow = ({ deal, rank }: { deal: Deal; rank: number }) => {
  const { inputs, results } = deal
  const estimated = (key: 'vacancyPercent' | 'propertyTaxRate') =>
    deal.estimatedInputs.includes(key) ? '*' : ''

  return (
    <tr className="align-top">
      <td className="px-3 py-3 font-mono text-xs text-zinc-600">{rank}</td>
      <td className="px-3 py-3">
        <Link to={`/market/${deal.marketId}`} className="font-medium text-white hover:underline">
          {deal.city}, {deal.state}
        </Link>
        <p className="mt-1 text-xs text-zinc-600">
          Vacancy {percent(inputs.vacancyPercent)}
          {estimated('vacancyPercent')} · Tax {percent(inputs.propertyTaxRate, 2)}
          {estimated('propertyTaxRate')}
        </p>
      </td>
      <td className="px-3 py-3 font-mono">{currency(inputs.purchasePrice)}</td>
      <td className="px-3 py-3 font-mono">{currency(inputs.rentMonthly)}</td>
      <td
        className={[
          'px-3 py-3 font-mono font-semibold',
          results.monthlyCashFlow >= 0 ? 'text-emerald-400' : 'text-red-400',
        ].join(' ')}
      >
        {signedCurrency(results.monthlyCashFlow)}
      </td>
      <td className="px-3 py-3 font-mono">{percent(results.cashOnCashReturn)}</td>
      <td className="px-3 py-3 font-mono">{percent(results.capRate)}</td>
      <td className="px-3 py-3 font-mono">{currency(results.downPayment)}</td>
      <td className="px-3 py-3">
        <div className="flex max-w-xs flex-wrap gap-1.5">
          {deal.highlights.map((note) => (
            <span
              key={note.text}
              className={[
                'rounded-full border px-2 py-0.5 text-[11px]',
                note.tone === 'positive'
                  ? 'border-emerald-500/30 text-emerald-300'
                  : 'border-amber-500/30 text-amber-300',
              ].join(' ')}
            >
              {note.text}
            </span>
          ))}
        </div>
      </td>
      <td className="px-3 py-3">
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
          className="whitespace-nowrap text-xs font-medium text-zinc-300 underline underline-offset-2 hover:text-white"
        >
          Open in calculator
        </Link>
      </td>
    </tr>
  )
}
