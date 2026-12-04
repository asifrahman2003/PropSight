import { motion } from 'framer-motion'
import { ArrowLeft, Bookmark, BookmarkCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ForecastProjectionChart } from '../components/charts/ForecastProjectionChart'
import {
  MarketPressureChart,
  MarketTrendChart,
} from '../components/charts/MarketTrendChart'
import { InsightBadge } from '../components/market/InsightBadge'
import { MetricCard } from '../components/market/MetricCard'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { SectionHeading } from '../components/shared/SectionHeading'
import { useWatchlist } from '../context/watchlist'
import { marketsApi } from '../services/marketsApi'
import type { Insight, MarketData, MarketForecast, TrendPoint } from '../types/market'
import { compactNumber, currency, percent } from '../utils/formatters'

const decimalValue = (value: number) => value.toFixed(1)

// Vacancy and affordability are only known as a single current value today, and
// the backend repeats that value for every month. A chart of that series is a
// flat line that looks like real history, so only chart series that change.
const hasSeriesHistory = (
  trend: TrendPoint[],
  key: 'affordability' | 'vacancyRate',
) => new Set(trend.map((point) => point[key])).size > 1

export const MarketDetailsPage = () => {
  const { id } = useParams()
  const { isSaved, toggleSavedMarket } = useWatchlist()
  const [market, setMarket] = useState<MarketData | null>(null)
  const [insights, setInsights] = useState<Insight[]>([])
  const [forecast, setForecast] = useState<MarketForecast | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    const loadMarket = async () => {
      if (!id) {
        setLoading(false)
        setError('No market id was provided.')
        return
      }

      setLoading(true)
      setError(null)

      try {
        const [marketResponse, insightResponse, forecastResponse] = await Promise.all([
          marketsApi.getMarket(id),
          marketsApi.getInsights(id),
          marketsApi.getForecast(id, 3),
        ])

        if (!cancelled) {
          setMarket(marketResponse.market)
          setInsights(insightResponse.insights)
          setForecast(forecastResponse)
        }
      } catch (requestError) {
        if (!cancelled) {
          setMarket(null)
          setInsights([])
          setForecast(null)
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load this market.',
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadMarket()

    return () => {
      cancelled = true
    }
  }, [id, reloadKey])

  if (loading) {
    return <LoadingState label="Loading market dashboard..." />
  }

  if (error) {
    return (
      <ErrorState
        message={error}
        onRetry={() => setReloadKey((currentKey) => currentKey + 1)}
      />
    )
  }

  if (!market) {
    return (
      <section className="rounded-[8px] border border-dashed border-white/20 bg-black p-10 text-center">
        <h1 className="font-heading text-2xl text-white">Market not found</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Try a different market from the explore page.
        </p>
        <Link
          to="/explore"
          className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to explore
        </Link>
      </section>
    )
  }

  const saved = isSaved(market.id)
  const hasAffordability = market.dataCoverage?.affordabilityIndex !== false
  const hasVacancy = market.dataCoverage?.vacancyRate !== false
  const hasPressureHistory =
    hasAffordability &&
    hasVacancy &&
    (hasSeriesHistory(market.trend, 'affordability') ||
      hasSeriesHistory(market.trend, 'vacancyRate'))

  return (
    <div className="space-y-7">
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42 }}
        className="border border-white/10 bg-black p-4 sm:p-5 md:p-7"
      >
        <div className="flex flex-col items-stretch justify-between gap-4 sm:flex-row sm:flex-wrap sm:items-center">
          <div>
            <p className="text-xs uppercase text-zinc-500">
              Market Dashboard
            </p>
            <h1 className="mt-2 font-heading text-3xl font-semibold text-white md:text-4xl">
              {market.city}, {market.state}
            </h1>
            <p className="mt-2 text-sm text-zinc-500">
              {market.metro} / {market.county}
            </p>
          </div>

          <button
            type="button"
            onClick={() => toggleSavedMarket(market.id)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-[6px] border border-white/15 bg-white/5 px-4 text-sm font-semibold text-zinc-100 transition hover:border-white/30 hover:bg-white hover:text-black"
          >
            {saved ? (
              <BookmarkCheck className="h-4 w-4" />
            ) : (
              <Bookmark className="h-4 w-4" />
            )}
            {saved ? 'Saved to watchlist' : 'Save market'}
          </button>
        </div>

        <p className="mt-4 max-w-4xl text-sm leading-relaxed text-zinc-400 md:text-base">
          {market.overview}
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          {insights.map((insight) => (
            <InsightBadge key={insight.label} insight={insight} />
          ))}
        </div>
      </motion.section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Typical Home Value"
          value={currency(market.metrics.typicalHomeValue)}
          animatedValue={market.metrics.typicalHomeValue}
          formatAnimatedValue={currency}
          trend={`YoY ${percent(market.metrics.homeGrowthYoY)}`}
        />
        <MetricCard
          label="Typical Monthly Rent"
          value={currency(market.metrics.typicalRent)}
          animatedValue={market.metrics.typicalRent}
          formatAnimatedValue={currency}
          trend={`YoY ${percent(market.metrics.rentGrowthYoY)}`}
        />
        <MetricCard
          label="Rent-to-Price Ratio"
          value={percent(market.metrics.rentToPriceRatio)}
          animatedValue={market.metrics.rentToPriceRatio}
          formatAnimatedValue={percent}
          trend="Higher generally supports cash flow"
        />
        <MetricCard
          label="Affordability Index"
          value={hasAffordability ? market.metrics.affordabilityIndex.toFixed(1) : 'Not available'}
          animatedValue={hasAffordability ? market.metrics.affordabilityIndex : undefined}
          formatAnimatedValue={hasAffordability ? decimalValue : undefined}
          trend={hasAffordability ? 'Lower means higher affordability pressure' : 'Pending Census ACS enrichment'}
        />
        <MetricCard
          label="Vacancy Rate"
          value={hasVacancy ? percent(market.metrics.vacancyRate) : 'Not available'}
          animatedValue={hasVacancy ? market.metrics.vacancyRate : undefined}
          formatAnimatedValue={hasVacancy ? percent : undefined}
          trend={hasVacancy ? 'Lower can indicate stronger demand' : 'Pending Census ACS enrichment'}
        />
        <MetricCard
          label="Population"
          value={compactNumber(market.population)}
          animatedValue={market.population}
          formatAnimatedValue={compactNumber}
          trend="City population estimate"
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <MarketTrendChart data={market.trend} />
        {hasPressureHistory ? (
          <MarketPressureChart data={market.trend} />
        ) : hasAffordability && hasVacancy ? (
          <article className="flex min-h-72 items-center justify-center border border-white/10 bg-black p-6 text-center">
            <div className="max-w-sm">
              <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
                Market Pressure
              </p>
              <p className="mt-3 font-heading text-lg font-semibold text-white">
                Current snapshot only
              </p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-500">
                Vacancy {percent(market.metrics.vacancyRate)} / Affordability{' '}
                {market.metrics.affordabilityIndex.toFixed(1)}. Monthly history
                is not available yet, so no trend is charted.
              </p>
            </div>
          </article>
        ) : (
          <article className="flex min-h-72 items-center justify-center border border-white/10 bg-black p-6 text-center">
            <div className="max-w-sm">
              <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
                Market Pressure
              </p>
              <p className="mt-3 font-heading text-lg font-semibold text-white">
                Census enrichment pending
              </p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-500">
                Vacancy and affordability are intentionally withheld until a compatible ACS profile is loaded.
              </p>
            </div>
          </article>
        )}
      </section>

      {forecast ? (
        <section className="grid gap-4 xl:grid-cols-[1.4fr_0.8fr]">
          <ForecastProjectionChart
            actual={market.trend}
            projection={forecast.projection}
            method={forecast.method}
          />

          <article className="border border-white/10 bg-black p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
              Projection Readout
            </p>
            <p className="mt-1 font-heading text-base font-semibold text-white">
              Next 3 months
            </p>

            <div className="mt-5 divide-y divide-white/10 border border-white/10">
              {forecast.projection.map((point) => (
                <div
                  key={point.month}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 p-3 text-sm sm:gap-4 sm:p-4"
                >
                  <div>
                    <p className="font-semibold text-white">{point.month}</p>
                    <p className="mt-1 text-zinc-500">
                      Rent {currency(point.rent)}
                      {hasPressureHistory ? ` / Vacancy ${percent(point.vacancyRate)}` : ''}
                    </p>
                  </div>
                    <p className="whitespace-nowrap font-mono text-xs text-amber-300 sm:text-sm">
                    {currency(point.homeValue)}
                  </p>
                </div>
              ))}
            </div>

            {forecast.generatedFrom ? (
              <p className="mt-4 text-xs leading-relaxed text-zinc-600">
                Generated from recent movement between{' '}
                {forecast.generatedFrom.startMonth} and{' '}
                {forecast.generatedFrom.endMonth}. This is a directional
                baseline, not investment advice.
              </p>
            ) : null}
          </article>
        </section>
      ) : null}

      <section className="border border-white/10 bg-black p-4 sm:p-5">
        <SectionHeading
          eyebrow="Next"
          title="Continue analysis"
          description="Compare this market against other metros or run a property-level scenario in the calculator."
        />
        <div className="mt-4 grid gap-3 text-sm sm:flex sm:flex-wrap">
          <Link
            to="/compare"
            className="inline-flex min-h-11 items-center justify-center rounded-[6px] border border-white/20 bg-white px-4 py-2 font-semibold text-black"
          >
            Compare markets
          </Link>
          <Link
            to="/calculator"
            className="inline-flex min-h-11 items-center justify-center rounded-[6px] border border-white/20 bg-white/5 px-4 py-2 font-semibold text-zinc-100"
          >
            Open calculator
          </Link>
        </div>
      </section>
    </div>
  )
}
