/**
 * File: src/pages/InvestmentCalculatorPage.tsx
 * Author: Asifur Rahman
 * Purpose: Investment calculator page.
 */

import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CalculatorResults, CalculatorResultsSkeleton } from '../components/calculator/CalculatorResults'
import { Button, Field, FieldSection, PageHeader } from '../components/ui/primitives'
import { StableLabel } from '../components/ui/StableLabel'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useSiteStats } from '../hooks/useSiteStats'
import { fmtDay, fmtUSD } from '../lib/format'
import { scenarioStore } from '../lib/scenarios'
import { marketsApi } from '../services/marketsApi'
import type { MarketSummary } from '../types/market'
import { CALCULATOR_PARAMS, calculatorLink } from '../utils/calculatorLink'
import { calculateInvestment, type InvestmentInputs } from '../utils/investment'

/** Used when the API is offline; otherwise the rate is today's average. */
const FALLBACK_RATE = 6.5

const DEFAULTS: InvestmentInputs = {
  purchasePrice: 420000,
  downPaymentPercent: 20,
  mortgageRatePercent: FALLBACK_RATE,
  propertyTaxAnnual: 4200,
  insuranceAnnual: 1600,
  expectedRentMonthly: 2300,
  maintenancePercent: 8,
  vacancyPercent: 5,
}

type Key = keyof InvestmentInputs
type Drafts = Record<Key, string>

const toDrafts = (inputs: InvestmentInputs): Drafts =>
  Object.fromEntries(Object.entries(inputs).map(([key, value]) => [key, String(value)])) as Drafts

/** Start from values in the link (from the Deal Finder or a market page). */
const draftsFromParams = (params: URLSearchParams): Drafts => {
  const drafts = toDrafts(DEFAULTS)

  for (const [key, param] of Object.entries(CALCULATOR_PARAMS)) {
    const value = Number(params.get(param))
    if (params.has(param) && Number.isFinite(value) && value >= 0) drafts[key as Key] = String(value)
  }

  return drafts
}

const num = (text: string) => {
  const value = Number(text.replace(/[$,\s]/g, ''))
  return Number.isFinite(value) && value >= 0 ? value : 0
}

export const InvestmentCalculatorPage = () => {
  useDocumentTitle('Investment calculator')
  const [searchParams] = useSearchParams()
  const stats = useSiteStats()
  const [drafts, setDrafts] = useState<Drafts>(() => draftsFromParams(searchParams))
  const [termYears, setTermYears] = useState('30')
  const [source, setSource] = useState<string | null>(() => searchParams.get('from'))
  // A rate in the link counts as the user's own; don't replace it.
  const [rateEdited, setRateEdited] = useState(() => searchParams.has(CALCULATOR_PARAMS.mortgageRatePercent))
  const [copied, setCopied] = useState(false)
  const [savedNote, setSavedNote] = useState(false)

  // Today's rate replaces the default until the user types their own. Results
  // wait for it, so the numbers don't jump after the page loads.
  const rateReady = rateEdited || stats.loaded
  const liveRate = !rateEdited && stats.mortgageRate != null ? stats.mortgageRate : null
  const inputs: InvestmentInputs = {
    ...(Object.fromEntries(Object.entries(drafts).map(([key, text]) => [key, num(text)])) as InvestmentInputs),
    ...(liveRate != null ? { mortgageRatePercent: liveRate } : {}),
  }
  const term = Math.min(40, Math.max(1, num(termYears) || 30))
  const outputs = calculateInvestment(inputs, term)
  const downPayment = (inputs.purchasePrice * inputs.downPaymentPercent) / 100

  const update = (key: Key) => (value: string) => {
    if (key === 'mortgageRatePercent') setRateEdited(true)
    setDrafts((current) => ({ ...current, [key]: value }))
  }

  const loadMarket = (market: MarketSummary) => {
    const hasTax = Boolean(market.dataCoverage?.propertyTax && market.propertyTaxRate)
    setDrafts((current) => ({
      ...current,
      purchasePrice: String(Math.round(market.metrics.typicalHomeValue)),
      expectedRentMonthly: String(Math.round(market.metrics.typicalRent)),
      ...(hasTax
        ? { propertyTaxAnnual: String(Math.round((market.metrics.typicalHomeValue * (market.propertyTaxRate ?? 0)) / 100)) }
        : {}),
      ...(market.dataCoverage?.vacancyRate !== false ? { vacancyPercent: String(market.metrics.vacancyRate) } : {}),
    }))
    setSource(`${market.city}, ${market.state}`)
  }

  const reset = () => {
    setDrafts(toDrafts(DEFAULTS))
    setTermYears('30')
    setRateEdited(false)
    setSource(null)
  }

  const shareScenario = async () => {
    const path = calculatorLink(inputs, source ?? undefined)
    await navigator.clipboard.writeText(`${window.location.origin}${path}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const saveScenario = () => {
    scenarioStore.save({ label: source, inputs, loanTermYears: term })
    setSavedNote(true)
    setTimeout(() => setSavedNote(false), 2500)
  }

  const rateField = drafts.mortgageRatePercent
  const rateHelper =
    liveRate != null && stats.rateObservedAt
      ? `Today’s 30-yr average · PMMS, week of ${fmtDay(stats.rateObservedAt)}`
      : rateEdited
        ? 'Your rate'
        : 'Default rate (live average unavailable)'

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        eyebrow="Investment calculator"
        title="Model cash flow and returns."
        lede="Enter property assumptions to estimate cash flow, cap rate, gross rent multiplier and cash-on-cash return."
      />

      <div className="flex flex-wrap items-start gap-6">
        {/* Inputs */}
        <form className="min-w-0 flex-[1_1_520px] border border-ps-ink bg-ps-surface" onSubmit={(event) => event.preventDefault()}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ps-ink px-5 py-3.5">
            <MarketLoader onPick={loadMarket} />
            <Button size="sm" variant="ghost" onClick={reset}>
              Reset
            </Button>
          </div>
          {source ? (
            <p className="border-b border-ps-line bg-ps-field px-5 py-3 text-sm text-ps-ink-2">
              Started from typical values for <span className="font-semibold text-ps-ink">{source}</span>. Edit any field.
            </p>
          ) : null}

          <FieldSection n="01" title="Property">
            <Field id="price" label="Purchase price" prefix="$" value={drafts.purchasePrice} onChange={update('purchasePrice')} />
            <Field
              id="down"
              label="Down payment"
              suffix="%"
              value={drafts.downPaymentPercent}
              onChange={update('downPaymentPercent')}
              helper={`= ${fmtUSD(downPayment)} · loan ${fmtUSD(inputs.purchasePrice - downPayment)}`}
            />
          </FieldSection>
          <FieldSection n="02" title="Financing">
            <Field
              id="rate"
              label="Mortgage rate"
              suffix="% / yr"
              value={liveRate != null ? liveRate.toFixed(2) : rateField}
              onChange={update('mortgageRatePercent')}
              helper={rateHelper}
            />
            <Field id="term" label="Loan term" suffix="years" inputMode="numeric" value={termYears} onChange={setTermYears} helper="Fixed rate" />
          </FieldSection>
          <FieldSection n="03" title="Income">
            <Field id="rent" label="Monthly rent" prefix="$" suffix="/ mo" value={drafts.expectedRentMonthly} onChange={update('expectedRentMonthly')} />
            <Field id="vacancy" label="Vacancy rate" suffix="%" value={drafts.vacancyPercent} onChange={update('vacancyPercent')} />
          </FieldSection>
          <FieldSection n="04" title="Expenses" cols={3} last>
            <Field id="tax" label="Property tax" prefix="$" suffix="/ yr" value={drafts.propertyTaxAnnual} onChange={update('propertyTaxAnnual')} />
            <Field id="insurance" label="Insurance" prefix="$" suffix="/ yr" value={drafts.insuranceAnnual} onChange={update('insuranceAnnual')} />
            <Field id="maintenance" label="Maintenance reserve" suffix="% rent" value={drafts.maintenancePercent} onChange={update('maintenancePercent')} />
          </FieldSection>
        </form>

        {/* Results */}
        <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-3 lg:sticky lg:top-[120px]">
          {rateReady ? (
            <CalculatorResults
              inputs={inputs}
              outputs={outputs}
              actions={
                <>
                  <Button variant="primary" size="lg" className="flex-1 border-0 border-r" onClick={saveScenario}>
                    <StableLabel active={savedNote} idle="Save scenario" done="Saved ✓" />
                  </Button>
                  <Button variant="ghost" size="lg" className="flex-1 border-0 bg-ps-surface" onClick={() => void shareScenario()}>
                    <StableLabel active={copied} idle="Copy link" done="Link copied" />
                  </Button>
                </>
              }
            />
          ) : (
            <CalculatorResultsSkeleton />
          )}
          {savedNote ? (
            <p role="status" className="text-sm text-ps-ink-2">
              Saved in this browser.{' '}
              <Link to="/dashboard?tab=scenarios" className="ps-focus font-medium underline underline-offset-4">
                See your scenarios
              </Link>
            </p>
          ) : null}
          <Link
            to={`/deals?maxPrice=${Math.round(inputs.purchasePrice)}&downPaymentPercent=${inputs.downPaymentPercent}${
              rateEdited ? `&mortgageRate=${inputs.mortgageRatePercent}` : ''
            }`}
            className="ps-focus w-fit text-sm font-medium underline underline-offset-4"
          >
            Find cities that cash-flow at this price <span className="ps-arrow" aria-hidden="true">→</span>
          </Link>
          <p className="text-[13px] text-ps-muted">
            Estimates for research, not investment advice. A {term}-year fixed loan; no closing costs, appreciation or taxes on income.
          </p>
        </div>
      </div>
    </div>
  )
}

/** Search a market and fill the form with its typical values. */
function MarketLoader({ onPick }: { onPick: (market: MarketSummary) => void }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<MarketSummary[]>([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (query.trim().length < 2) return

    let cancelled = false
    const timer = setTimeout(() => {
      marketsApi
        .listMarkets(query.trim(), { limit: 6 })
        .then(({ markets }) => {
          if (!cancelled) setResults(markets)
        })
        .catch(() => undefined)
    }, 200)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query])

  const shown = query.trim().length >= 2 ? results : []

  return (
    <div className="relative min-w-0 flex-[1_1_260px]">
      <label className="flex h-10 items-center gap-2.5 border border-ps-line-strong bg-ps-field px-3 text-ps-muted focus-within:border-ps-ink">
        <Search size={16} aria-hidden="true" />
        <span className="ps-sr-only">Load a market’s typical values</span>
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Load a market’s typical values"
          className="min-w-0 flex-1 bg-transparent text-sm text-ps-ink outline-none placeholder:text-ps-muted"
        />
      </label>
      {open && shown.length ? (
        <ul className="absolute left-0 right-0 top-full z-20 border border-t-0 border-ps-ink bg-ps-field">
          {shown.map((market) => (
            <li key={market.id}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onPick(market)
                  setQuery('')
                  setOpen(false)
                }}
                className="ps-focus flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-ps-surface"
              >
                <span className="font-medium">
                  {market.city}, {market.state}
                </span>
                <span className="ps-mono text-xs text-ps-muted">
                  {fmtUSD(market.metrics.typicalHomeValue)} · {fmtUSD(market.metrics.typicalRent)}/mo
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
