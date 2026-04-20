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
import type { Insight, MarketData, MarketForecast } from '../types/market'
import { compactNumber, currency, percent } from '../utils/formatters'

const decimalValue = (value: number) => value.toFixed(1)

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

  return (
    <div className="space-y-7">
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42 }}
        className="border border-white/10 bg-black p-5 md:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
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
            className="inline-flex h-11 items-center gap-2 rounded-[6px] border border-white/15 bg-white/5 px-4 text-sm font-semibold text-zinc-100 transition hover:border-white/30 hover:bg-white hover:text-black"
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
          value={market.metrics.affordabilityIndex.toFixed(1)}
          animatedValue={market.metrics.affordabilityIndex}
          formatAnimatedValue={decimalValue}
          trend="Lower means higher affordability pressure"
        />
        <MetricCard
          label="Vacancy Rate"
          value={percent(market.metrics.vacancyRate)}
          animatedValue={market.metrics.vacancyRate}
          formatAnimatedValue={percent}
          trend="Lower can indicate stronger demand"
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
        <MarketPressureChart data={market.trend} />
      </section>

      {forecast ? (
        <section className="grid gap-4 xl:grid-cols-[1.4fr_0.8fr]">
          <ForecastProjectionChart
            actual={market.trend}
            projection={forecast.projection}
            method={forecast.method}
          />

          <article className="border border-white/10 bg-black p-5">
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
                  className="grid grid-cols-[1fr_auto] gap-4 p-4 text-sm"
                >
                  <div>
                    <p className="font-semibold text-white">{point.month}</p>
                    <p className="mt-1 text-zinc-500">
                      Rent {currency(point.rent)} / Vacancy{' '}
                      {percent(point.vacancyRate)}
                    </p>
                  </div>
                  <p className="font-mono text-amber-300">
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

      <section className="border border-white/10 bg-black p-5">
        <SectionHeading
          eyebrow="Next"
          title="Continue analysis"
          description="Compare this market against other metros or run a property-level scenario in the calculator."
        />
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <Link
            to="/compare"
            className="rounded-[6px] border border-white/20 bg-white px-4 py-2 font-semibold text-black"
          >
            Compare markets
          </Link>
          <Link
            to="/calculator"
            className="rounded-[6px] border border-white/20 bg-white/5 px-4 py-2 font-semibold text-zinc-100"
          >
            Open calculator
          </Link>
        </div>
      </section>
    </div>
  )
}
