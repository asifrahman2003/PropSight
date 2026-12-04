/**
 * File: src/pages/MarketDetailsPage.tsx
 * Author: Asifur Rahman
 * Purpose: Market dashboard: headline figures, history, 12 signals, forecast and next steps.
 */

import { ArrowRight, Bookmark } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChartHeader } from '../components/charts/ChartParts'
import { ForecastProjectionChart } from '../components/charts/ForecastProjectionChart'
import { MarketHistoryChart } from '../components/charts/HistoryCharts'
import { YearlyPressureChart } from '../components/charts/YearlyPressureChart'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { ButtonLink, Gauge } from '../components/ui/primitives'
import { useWatchlist } from '../context/watchlist'
import { CONSOLIDATED_CENSUS_NAMES } from '../data/censusPlaces'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { changeColor, fmtChange, fmtPct, fmtUSD } from '../lib/format'
import { sourceLine } from '../lib/provenance'
import { marketsApi } from '../services/marketsApi'
import type { Insight, MarketData, MarketForecast, MetricProvenance } from '../types/market'
import { calculatorLink } from '../utils/calculatorLink'

type Signal = {
  code: string
  label: string
  value: string | null
  valueClass?: string
  provenance?: MetricProvenance
  note?: string
}

// Insight chips: "caution" uses the negative colour.
const toneClass: Record<Insight['tone'], string> = {
  positive: 'border-ps-pos text-ps-pos',
  caution: 'border-ps-neg text-ps-neg',
  neutral: 'border-ps-line-strong text-ps-ink-2',
}

export const MarketDetailsPage = () => {
  const { id } = useParams()
  const { isSaved, toggleSavedMarket } = useWatchlist()
  const [market, setMarket] = useState<MarketData | null>(null)
  const [insights, setInsights] = useState<Insight[]>([])
  const [forecast, setForecast] = useState<MarketForecast | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  useDocumentTitle(market ? `${market.city}, ${market.state} market dashboard` : 'Market dashboard')

  // Load the market, its rule-based insights and a 3-month forecast in
  // parallel. If any of the three fails the page shows the error state.
  // The cancelled flag ignores a late response after navigating to another
  // market, so its data can't overwrite the new one.
  useEffect(() => {
    let cancelled = false

    if (!id) return

    Promise.all([marketsApi.getMarket(id), marketsApi.getInsights(id), marketsApi.getForecast(id, 3)])
      .then(([marketResponse, insightResponse, forecastResponse]) => {
        if (cancelled) return
        setMarket(marketResponse.market)
        setInsights(insightResponse.insights)
        setForecast(forecastResponse)
        setError(null)
      })
      .catch((requestError: unknown) => {
        if (cancelled) return
        setMarket(null)
        setError(requestError instanceof Error ? requestError.message : 'Unable to load this market.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [id, reloadKey])

  if (loading) return <LoadingState label="Loading market dashboard" rows={8} />

  if (error || !market) {
    return (
      <div className="flex flex-col gap-6">
        <ErrorState
          // A bad id gives a "not found" message from the API or the offline fallback.
          title={error?.includes('not found') ? 'Market not found' : 'Data request failed'}
          message={error ?? 'This market could not be loaded.'}
          onRetry={() => setReloadKey((key) => key + 1)}
        />
        <Link to="/explore" className="ps-focus w-fit font-medium underline underline-offset-4">
          ← Back to Explore
        </Link>
      </div>
    )
  }

  const name = `${market.city}, ${market.state}`
  const { metrics, provenance } = market
  const saved = isSaved(market.id)
  // Coverage flags say which sources actually reported for this city. Rent
  // burden and vacancy are hidden only when explicitly marked missing; tax and
  // market speed need a positive flag. Hidden values show as "No data".
  const hasRentBurden = market.dataCoverage?.rentBurden !== false
  const hasVacancy = market.dataCoverage?.vacancyRate !== false
  const hasTax = Boolean(market.dataCoverage?.propertyTax && market.propertyTaxRate)
  const speed = market.marketSpeed && market.dataCoverage?.marketSpeed ? market.marketSpeed : null
  // A trend line needs at least two years of Census rent-burden figures.
  const hasPressureHistory = (market.yearly?.filter((entry) => entry.rentBurden !== null).length ?? 0) >= 2
  const marketAccuracy = forecast?.accuracy?.market

  // Pre-fill the calculator with this city's typical home. The tax rate is a
  // percent of home value per year, converted here to annual dollars.
  const underwriteHref = calculatorLink(
    {
      purchasePrice: metrics.typicalHomeValue,
      expectedRentMonthly: metrics.typicalRent,
      // Leave the rate out so the calculator uses today's average.
      ...(hasTax ? { propertyTaxAnnual: (metrics.typicalHomeValue * (market.propertyTaxRate ?? 0)) / 100 } : {}),
      ...(hasVacancy ? { vacancyPercent: metrics.vacancyRate } : {}),
    },
    name,
  )

  // The 12 signal cards. A null value renders as "No data" rather than a
  // misleading zero. M-12 is this market's backtested mean absolute
  // percentage error (MAPE) for 3-month home value forecasts.
  const signals: Signal[] = [
    { code: 'M-01', label: 'Home value', value: fmtUSD(metrics.typicalHomeValue), provenance: provenance?.typicalHomeValue },
    { code: 'M-02', label: 'Home growth', value: fmtChange(metrics.homeGrowthYoY), valueClass: changeColor(metrics.homeGrowthYoY), provenance: provenance?.homeGrowthYoY },
    { code: 'M-03', label: 'Days to pending', value: speed ? `${Math.round(speed.daysToPending)} days` : null, provenance: provenance?.daysToPending, note: speed ? `${speed.metro} metro` : undefined },
    { code: 'M-04', label: 'Price cuts', value: speed ? fmtPct(speed.priceCutShare) : null, provenance: provenance?.priceCutShare, note: speed ? 'Share of listings' : undefined },
    { code: 'M-05', label: 'Typical rent', value: `${fmtUSD(metrics.typicalRent)}/mo`, provenance: provenance?.typicalRent },
    { code: 'M-06', label: 'Rent growth', value: fmtChange(metrics.rentGrowthYoY), valueClass: changeColor(metrics.rentGrowthYoY), provenance: provenance?.rentGrowthYoY },
    { code: 'M-07', label: 'Rent-to-income', value: hasRentBurden ? fmtPct(metrics.rentBurden) : null, provenance: provenance?.rentBurden, note: hasRentBurden ? 'Median gross rent ÷ renter household income; over 30% is cost-burdened' : undefined },
    { code: 'M-08', label: 'Rental vacancy', value: hasVacancy ? fmtPct(metrics.vacancyRate) : null, provenance: provenance?.vacancyRate },
    { code: 'M-09', label: 'Rent-to-price', value: fmtPct(metrics.rentToPriceRatio), provenance: provenance?.rentToPriceRatio, note: 'Annual rent ÷ home value' },
    { code: 'M-10', label: 'Property tax', value: hasTax ? fmtPct(market.propertyTaxRate ?? 0, 2) : null, provenance: provenance?.propertyTaxRate, note: hasTax ? 'Of home value per year' : undefined },
    { code: 'M-11', label: 'Population', value: market.population.toLocaleString('en-US'), provenance: provenance?.population },
    {
      code: 'M-12',
      label: '3-month forecast miss',
      value: marketAccuracy?.homeValueMape3m != null ? fmtPct(marketAccuracy.homeValueMape3m) : null,
      note: marketAccuracy?.homeValueMape3m != null ? 'Average home-value error, backtested' : undefined,
    },
  ]

  return (
    <div className="flex flex-col gap-7">
      <nav aria-label="Breadcrumb" className="ps-mono flex gap-2 text-xs uppercase tracking-[0.08em] text-ps-muted">
        <Link to="/explore" className="ps-focus hover:text-ps-ink hover:underline">
          Explore
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="text-ps-ink">
          {name}
        </span>
      </nav>

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-5 border-b border-ps-ink pb-7">
        <div className="flex min-w-0 flex-col gap-2.5">
          <span className="ps-eyebrow">Market dashboard · {market.county}</span>
          <h1 className="text-[44px] font-semibold leading-[0.95] tracking-[-0.045em] sm:text-[56px] lg:text-[72px]">{name}</h1>
          <p className="text-[17px] text-ps-ink-2">{market.metro} metro</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => toggleSavedMarket(market.id)}
            aria-pressed={saved}
            className="ps-focus flex h-11 items-center gap-2 border border-ps-ink px-4 text-sm font-medium ps-sweep"
          >
            <Bookmark size={16} aria-hidden="true" fill={saved ? '#FF5A1F' : 'none'} />
            {saved ? 'Saved' : 'Save market'}
          </button>
          <ButtonLink to={`/compare?markets=${market.id}`}>Add to compare</ButtonLink>
          <ButtonLink to={underwriteHref} variant="primary">
            Underwrite a home here <ArrowRight size={16} aria-hidden="true" />
          </ButtonLink>
        </div>
      </div>

      {/* Overview */}
      <div className="flex flex-col gap-4">
        <p className="max-w-[860px] text-[17px] leading-relaxed text-ps-ink-2">{market.overview}</p>
        {insights.length ? (
          <ul className="flex flex-wrap gap-2" aria-label="Signals">
            {insights.map((insight) => (
              <li key={insight.label} className={`ps-mono border bg-ps-field px-2.5 py-1 text-xs ${toneClass[insight.tone]}`}>
                {insight.label}
              </li>
            ))}
          </ul>
        ) : null}
        {/* Consolidated city-counties: the Census reports the combined area, so say so. */}
        {CONSOLIDATED_CENSUS_NAMES[market.id] ? (
          <p className="border-l-2 border-ps-ink pl-3 text-[15px] leading-relaxed text-ps-ink-2">
            Census figures (population, rent-to-income, vacancy, property tax) cover the{' '}
            <span className="font-medium text-ps-ink">{CONSOLIDATED_CENSUS_NAMES[market.id]}</span>: the combined city
            and county, which is how the Census reports {market.city}.
          </p>
        ) : null}
        {market.dataWarnings?.length ? (
          <div className="border border-ps-ink bg-ps-field px-5 py-4">
            <p className="ps-eyebrow mb-1.5">Data note</p>
            {market.dataWarnings.map((warning) => (
              <p key={warning} className="text-[15px] leading-relaxed text-ps-ink-2">
                {warning}
              </p>
            ))}
          </div>
        ) : null}
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 border border-ps-ink bg-ps-surface lg:grid-cols-4">
        <Kpi label="Typical home value" value={fmtUSD(metrics.typicalHomeValue)} className="border-b border-r border-ps-ink lg:border-b-0" />
        <Kpi
          label="Typical rent"
          value={fmtUSD(metrics.typicalRent)}
          suffix=" /mo"
          className="border-b border-ps-ink lg:border-b-0 lg:border-r"
        />
        <Kpi
          label="Home value growth · YoY"
          value={fmtChange(metrics.homeGrowthYoY)}
          valueClass={changeColor(metrics.homeGrowthYoY)}
          className="border-r border-ps-ink"
        />
        <div className="bg-ps-ink px-5 py-5 text-white md:px-6">
          <div className="ps-mono text-[11px] uppercase tracking-[0.1em] text-[#B5B3AD]">Rent-to-price</div>
          <div className="ps-mono mt-2 text-[28px] tracking-[-0.03em] text-ps-accent md:text-[36px]">{fmtPct(metrics.rentToPriceRatio)}</div>
          <div className="mt-2.5 [&>div]:bg-ps-dark-line">
            <Gauge value={metrics.rentToPriceRatio} label="Rent-to-price on a 0 to 10 percent scale" />
          </div>
        </div>
      </div>

      <MarketHistoryChart marketId={market.id} />

      {/* All 12 signals */}
      <section className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[28px] font-semibold tracking-[-0.02em]">All 12 signals</h2>
          <Link to="/methodology" className="ps-focus text-sm font-medium underline underline-offset-4">
            How these are calculated
          </Link>
        </div>
        <div className="grid grid-cols-1 border border-ps-ink bg-ps-surface sm:grid-cols-2 lg:grid-cols-4">
          {signals.map((signal, index) => (
            <div
              key={signal.code}
              className={[
                'flex flex-col gap-1 border-ps-line px-5 py-[18px]',
                // Hairlines between cells; the grid stays full at every width.
                index < signals.length - 1 ? 'border-b' : '',
                index % 2 === 0 ? 'sm:border-r' : '',
                index >= signals.length - 2 ? 'sm:border-b-0' : '',
                index % 4 !== 3 ? 'lg:border-r' : 'lg:border-r-0',
                index >= signals.length - 4 ? 'lg:border-b-0' : 'lg:border-b',
              ].join(' ')}
            >
              <div className="ps-mono text-[11px] uppercase tracking-[0.08em] text-ps-muted">
                {signal.code} · {signal.label}
              </div>
              <div className={`ps-mono text-[22px] ${signal.value == null ? 'text-ps-muted' : signal.valueClass ?? ''}`}>
                {signal.value ?? 'No data'}
              </div>
              {signal.note ? <div className="text-xs text-ps-ink-2">{signal.note}</div> : null}
              <div className="text-[11px] text-ps-muted">
                {signal.value == null ? 'Not published for this city' : sourceLine(signal.provenance) ?? (signal.code === 'M-12' ? 'PropSight backtest' : '')}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Forecast + pressure */}
      <div className="grid gap-6 xl:grid-cols-2">
        {forecast ? (
          <section className="flex min-w-0 flex-col border border-ps-ink bg-ps-surface">
            <ChartHeader eyebrow="Forecast" title="Next 3 months" />
            <ForecastProjectionChart actual={market.trend} projection={forecast.projection} />
            <dl className="grid grid-cols-3 border-t border-ps-line">
              {forecast.projection.map((point, index) => (
                <div key={point.month} className={`px-5 py-3.5 ${index > 0 ? 'border-l border-ps-line' : ''}`}>
                  <dt className="ps-mono text-[11px] uppercase tracking-[0.08em] text-ps-muted">{point.month}</dt>
                  <dd className="ps-mono mt-1 text-[15px]">{fmtUSD(point.homeValue)}</dd>
                  <dd className="ps-mono text-[13px] text-ps-ink-2">{fmtUSD(point.rent)}/mo</dd>
                </div>
              ))}
            </dl>
            <p className="border-t border-ps-line px-5 py-4 text-[13px] leading-relaxed text-ps-muted">
              {/* The track record sentence only appears once a backtest has scored this market. */}
              {marketAccuracy?.homeValueMape3m != null && marketAccuracy.rentMape3m != null ? (
                <>
                  <span className="font-semibold text-ps-ink">Track record:</span> replayed on {market.city}’s history since{' '}
                  {forecast.accuracy?.backtestPeriod?.start.slice(0, 4)}, 3-month forecasts missed by{' '}
                  {fmtPct(marketAccuracy.homeValueMape3m)} on home value and {fmtPct(marketAccuracy.rentMape3m)} on rent on average
                  {forecast.accuracy?.overall?.homeValue != null && forecast.accuracy.overall.rent != null
                    ? ` (all markets: ${fmtPct(forecast.accuracy.overall.homeValue)} and ${fmtPct(forecast.accuracy.overall.rent)})`
                    : ''}
                  .{' '}
                </>
              ) : null}
              A trend baseline ({forecast.method}), not investment advice.{' '}
              <Link to="/methodology" className="ps-focus underline underline-offset-2">
                How this is measured
              </Link>
            </p>
          </section>
        ) : null}

        {/* Yearly rent-burden and vacancy chart, or a text snapshot when there is no history. */}
        {hasPressureHistory && market.yearly ? (
          <YearlyPressureChart data={market.yearly} />
        ) : (
          <section className="flex min-w-0 flex-col border border-ps-ink bg-ps-surface">
            <ChartHeader eyebrow="Market pressure" title={hasRentBurden && hasVacancy ? 'Current snapshot only' : 'Census data pending'} />
            <p className="px-5 py-6 leading-relaxed text-ps-ink-2">
              {hasRentBurden && hasVacancy
                ? `Rental vacancy ${fmtPct(metrics.vacancyRate)} and rent-to-income ${fmtPct(metrics.rentBurden)}. The Census does not publish yearly figures for this city, so no trend is charted.`
                : 'Rental vacancy and rent-to-income are withheld until Census ACS data is loaded for this city.'}
            </p>
          </section>
        )}
      </div>

      {/* Next steps */}
      <section className="flex flex-wrap gap-6">
        <div className="flex flex-[1_1_400px] flex-col gap-3.5 bg-ps-ink p-7 text-ps-dark-text">
          <span className="ps-mono text-xs tracking-[0.12em] text-[#B5B3AD]">UNDERWRITE</span>
          <span className="text-2xl font-semibold tracking-[-0.02em] text-white">Run the numbers on a typical {market.city} home.</span>
          <span className="text-[15px] text-[#B5B3AD]">
            Opens the calculator pre-filled with {fmtUSD(metrics.typicalHomeValue)} and {fmtUSD(metrics.typicalRent)}/mo rent
            {hasTax ? ', the city’s property tax rate' : ''}
            {hasVacancy ? ' and rental vacancy' : ''}.
          </span>
          <Link to={underwriteHref} className="ps-focus flex h-12 w-fit items-center bg-ps-accent px-5 font-semibold text-ps-ink ps-sweep-accent">
            Open calculator <span className="ps-arrow" aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="flex flex-[1_1_400px] flex-col gap-3.5 border border-ps-ink bg-ps-surface p-7">
          <span className="ps-mono text-xs tracking-[0.12em] text-ps-muted">COMPARE</span>
          <span className="text-2xl font-semibold tracking-[-0.02em]">See how {market.city} stacks up.</span>
          <span className="text-[15px] text-ps-ink-2">Line it up against up to three other markets.</span>
          <Link
            to={`/compare?markets=${market.id}`}
            className="ps-focus flex h-12 w-fit items-center border border-ps-ink px-5 font-medium ps-sweep"
          >
            Compare markets
          </Link>
        </div>
      </section>
    </div>
  )
}

function Kpi({
  label,
  value,
  suffix,
  valueClass = '',
  className = '',
}: {
  label: string
  value: string
  suffix?: string
  valueClass?: string
  className?: string
}) {
  return (
    <div className={`px-5 py-5 md:px-6 ${className}`}>
      <div className="ps-mono text-[11px] uppercase tracking-[0.1em] text-ps-muted">{label}</div>
      <div className={`ps-mono mt-2 text-[28px] tracking-[-0.03em] md:text-[36px] ${valueClass}`}>
        {value}
        {suffix ? <span className="text-base text-ps-muted">{suffix}</span> : null}
      </div>
    </div>
  )
}
