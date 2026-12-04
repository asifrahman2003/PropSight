/**
 * File: src/pages/SavedMarketsDashboardPage.tsx
 * Author: Asifur Rahman
 * Purpose: Saved page: saved markets and calculator scenarios.
 */

import { X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { ButtonLink, PageHeader, Segmented } from '../components/ui/primitives'
import { useAuth } from '../context/auth'
import { useWatchlist } from '../context/watchlist'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { changeColor, fmtChange, fmtDay, fmtPct, fmtUSD } from '../lib/format'
import { scenarioStore, useSavedScenarios, type SavedScenario } from '../lib/scenarios'
import { hasApiBaseUrl } from '../services/apiClient'
import { marketsApi } from '../services/marketsApi'
import type { MarketData } from '../types/market'
import { calculatorLink } from '../utils/calculatorLink'
import { calculateInvestment } from '../utils/investment'

type Tab = 'markets' | 'scenarios'

export const SavedMarketsDashboardPage = () => {
  useDocumentTitle('Saved')
  const { savedMarketIds, toggleSavedMarket, loadingSavedMarkets, savedMarketsError, reloadSavedMarkets } = useWatchlist()
  const { user } = useAuth()
  // Calculator scenarios always live in localStorage, even when signed in.
  const scenarios = useSavedScenarios()
  // The active tab is kept in the URL (?tab=scenarios) so it can be linked to.
  const [searchParams, setSearchParams] = useSearchParams()
  const tab: Tab = searchParams.get('tab') === 'scenarios' ? 'scenarios' : 'markets'
  const [markets, setMarkets] = useState<MarketData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  // A watchlist sync error takes priority over a market detail fetch error.
  const combinedError = savedMarketsError ?? error

  // Fetch full details for each saved id once the watchlist has loaded. This
  // re-runs on every save or remove; the cancelled flag drops stale results.
  // One failed market fails the whole batch and shows the retry state.
  useEffect(() => {
    if (loadingSavedMarkets) return
    let cancelled = false

    Promise.all(savedMarketIds.map((marketId) => marketsApi.getMarket(marketId)))
      .then((responses) => {
        if (cancelled) return
        setMarkets(responses.map(({ market }) => market))
        setError(null)
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Unable to load saved markets.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [loadingSavedMarkets, reloadKey, savedMarketIds])

  // Saved order, minus any just removed.
  const shown = savedMarketIds
    .map((id) => markets.find((market) => market.id === id))
    .filter((market): market is MarketData => Boolean(market))

  return (
    <div className="flex flex-col gap-7">
      <PageHeader eyebrow="Your workspace" title="Saved" />

      <div className="w-fit">
      <Segmented<Tab>
        label="Saved items"
        value={tab}
        onChange={(next) => setSearchParams(next === 'scenarios' ? { tab: 'scenarios' } : {}, { replace: true })}
        options={[
          { value: 'markets', label: `Markets ${savedMarketIds.length}` },
          { value: 'scenarios', label: `Scenarios ${scenarios.length}` },
        ]}
      />
      </div>

      {/* Guest notice: saved markets stay in this browser until the user signs in. */}
      {hasApiBaseUrl && !user && tab === 'markets' ? (
        <div className="flex flex-wrap items-center justify-between gap-4 border border-dashed border-ps-ink px-5 py-4">
          <p className="text-[15px] text-ps-ink-2">
            Saved markets are kept on this device. Sign in to keep them on every device.
          </p>
          <ButtonLink to="/login" variant="dark">
            Sign in
          </ButtonLink>
        </div>
      ) : null}

      {tab === 'markets' ? (
        combinedError ? (
          <ErrorState
            message={combinedError}
            onRetry={() => {
              // Retry both the watchlist sync and the per-market fetch.
              reloadSavedMarkets()
              setReloadKey((key) => key + 1)
            }}
          />
        ) : loading || loadingSavedMarkets ? (
          <LoadingState label="Loading saved markets" rows={3} />
        ) : shown.length === 0 ? (
          <EmptyState
            title="No saved markets yet"
            body="Save markets from Explore or a market dashboard to track them here."
            action={<ButtonLink to="/explore" variant="primary">Explore markets <span className="ps-arrow" aria-hidden="true">→</span></ButtonLink>}
          />
        ) : (
          <section className="border border-ps-ink bg-ps-surface">
            <div className="ps-mono flex flex-wrap items-center justify-between gap-3 border-b border-ps-ink px-5 py-3 text-xs uppercase tracking-[0.12em]">
              <span>Saved markets · {shown.length}</span>
              {/* Compare takes at most 4 markets (MAX_COMPARE), so link the first 4. */}
              {shown.length >= 2 ? (
                <Link
                  to={`/compare?markets=${shown.slice(0, 4).map((market) => market.id).join(',')}`}
                  className="ps-focus ps-sans text-sm font-medium normal-case tracking-normal underline underline-offset-4"
                >
                  {shown.length === 2 ? 'Compare both' : `Compare ${Math.min(shown.length, 4)}`} <span className="ps-arrow" aria-hidden="true">→</span>
                </Link>
              ) : null}
            </div>
            <ul>
              {shown.map((market, index) => (
                <li
                  key={market.id}
                  className={`flex flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4 ${index < shown.length - 1 ? 'border-b border-ps-line' : ''}`}
                >
                  <div className="min-w-[200px] flex-1">
                    <Link to={`/market/${market.id}`} className="ps-focus text-[17px] font-semibold hover:underline">
                      {market.city}, {market.state}
                    </Link>
                    <div className="text-[13px] text-ps-muted">{market.metro}</div>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-4">
                    <Stat label="Home value" value={fmtUSD(market.metrics.typicalHomeValue)} />
                    <Stat label="Rent" value={fmtUSD(market.metrics.typicalRent)} />
                    <Stat label="Growth" value={fmtChange(market.metrics.homeGrowthYoY)} valueClass={changeColor(market.metrics.homeGrowthYoY)} />
                    <Stat label="Rent/price" value={fmtPct(market.metrics.rentToPriceRatio)} />
                  </dl>
                  <div className="flex gap-2">
                    <ButtonLink to={`/market/${market.id}`} size="sm">
                      Open
                    </ButtonLink>
                    <button
                      type="button"
                      aria-label={`Remove ${market.city}, ${market.state}`}
                      onClick={() => toggleSavedMarket(market.id)}
                      className="ps-focus flex h-9 w-9 items-center justify-center border border-ps-line-strong hover:border-ps-ink"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )
      ) : (
        // Scenarios tab
        <section className="flex flex-col gap-3">
          <p className="text-sm text-ps-muted">Scenarios are saved in this browser from the calculator.</p>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {/* Scenarios are stored newest first, so count down to keep SCN-01 as the oldest. */}
            {scenarios.map((scenario, index) => (
              <ScenarioCard key={scenario.id} scenario={scenario} code={`SCN-${String(scenarios.length - index).padStart(2, '0')}`} />
            ))}
            <Link
              to="/calculator"
              className="ps-focus flex min-h-[240px] flex-col items-center justify-center gap-2 border border-dashed border-ps-ink text-ps-ink-2 hover:bg-ps-surface"
            >
              <span className="text-3xl leading-none">+</span>
              <span className="font-medium">New scenario</span>
            </Link>
          </div>
        </section>
      )}
    </div>
  )
}

function Stat({ label, value, valueClass = '' }: { label: string; value: string; valueClass?: string }) {
  return (
    <div>
      <dt className="ps-mono text-[11px] uppercase tracking-[0.08em] text-ps-muted">{label}</dt>
      <dd className={`ps-mono text-[15px] ${valueClass}`}>{value}</dd>
    </div>
  )
}

function EmptyState({ title, body, action }: { title: string; body: string; action: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 border border-dashed border-ps-ink bg-ps-surface p-8">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-ps-ink-2">{body}</p>
      {action}
    </div>
  )
}

function ScenarioCard({ scenario, code }: { scenario: SavedScenario; code: string }) {
  const { inputs } = scenario
  // Only the inputs are stored; results are recalculated on render, so they
  // always reflect the current calculator formulas.
  const results = calculateInvestment(inputs, scenario.loanTermYears)
  const negative = results.monthlyCashFlow < 0

  return (
    <article className="flex flex-col border border-ps-ink bg-ps-surface">
      <div className="ps-mono flex items-center justify-between border-b border-ps-line py-2 pl-5 pr-2 text-xs tracking-[0.1em] text-ps-muted">
        <span>
          {code} · RATE {inputs.mortgageRatePercent.toFixed(2)}%
        </span>
        <button
          type="button"
          aria-label={`Delete scenario ${code}`}
          onClick={() => scenarioStore.remove(scenario.id)}
          className="ps-focus flex h-9 w-9 items-center justify-center hover:text-ps-ink"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="flex flex-col gap-1 px-5 py-4">
        <span className="text-[17px] font-semibold">{scenario.label ?? 'Custom scenario'}</span>
        <span className="text-sm text-ps-ink-2">
          {fmtUSD(inputs.purchasePrice)} purchase · {inputs.downPaymentPercent}% down · rent {fmtUSD(inputs.expectedRentMonthly)}/mo
        </span>
        <span className="ps-mono text-[11px] text-ps-muted">Saved {fmtDay(scenario.savedAt)}</span>
      </div>
      <div className="border-t border-ps-line px-5 py-3">
        <div className="ps-mono text-[11px] uppercase tracking-[0.08em] text-ps-muted">Cash flow</div>
        <div className={`ps-mono text-[26px] ${negative ? 'text-ps-neg' : 'text-ps-pos'}`}>{fmtUSD(results.monthlyCashFlow)}/mo</div>
      </div>
      <dl className="grid grid-cols-3 border-t border-ps-line">
        <Cell label="Cap" value={fmtPct(results.capRate)} />
        <Cell label="CoC" value={fmtPct(results.cashOnCashReturn)} border />
        <Cell label="GRM" value={`${results.grossRentMultiplier.toFixed(2)}×`} border />
      </dl>
      <Link
        to={calculatorLink(inputs, scenario.label ?? undefined)}
        className="ps-focus mt-auto flex h-12 items-center justify-between border-t border-ps-ink px-5 font-medium ps-sweep"
      >
        Open in calculator <span className="ps-arrow" aria-hidden="true">→</span>
      </Link>
    </article>
  )
}

function Cell({ label, value, border }: { label: string; value: string; border?: boolean }) {
  return (
    <div className={`px-5 py-3 ${border ? 'border-l border-ps-line' : ''}`}>
      <dt className="ps-mono text-[11px] uppercase tracking-[0.08em] text-ps-muted">{label}</dt>
      <dd className="ps-mono text-[15px]">{value}</dd>
    </div>
  )
}
