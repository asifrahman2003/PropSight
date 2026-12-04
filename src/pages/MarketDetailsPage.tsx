import { motion } from 'framer-motion'
import { ArrowLeft, Bookmark, BookmarkCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ForecastProjectionChart } from '../components/charts/ForecastProjectionChart'
import { MarketHistoryChart } from '../components/charts/HistoryCharts'
import { YearlyPressureChart } from '../components/charts/MarketTrendChart'
import { InsightBadge } from '../components/market/InsightBadge'
import { MetricCard } from '../components/market/MetricCard'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { SectionHeading } from '../components/shared/SectionHeading'
import { useWatchlist } from '../context/watchlist'
import { marketsApi } from '../services/marketsApi'
import type { Insight, MarketData, MarketForecast } from '../types/market'
import { calculatorLink } from '../utils/calculatorLink'
import { compactNumber, currency, percent } from '../utils/formatters'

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
  const hasRentBurden = market.dataCoverage?.rentBurden !== false
  const hasVacancy = market.dataCoverage?.vacancyRate !== false
  // At least two yearly points are needed to draw a trend.
  const hasPressureHistory =
    (market.yearly?.filter((entry) => entry.rentBurden !== null).length ?? 0) >= 2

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

        {market.dataWarnings?.length ? (
          <div className="mt-5 space-y-1.5 border-l-2 border-amber-500/60 pl-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-300/80">
              Data note
            </p>
            {market.dataWarnings.map((warning) => (
              <p key={warning} className="text-sm leading-relaxed text-zinc-400">
                {warning}
              </p>
            ))}
          </div>
        ) : null}
      </motion.section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Typical Home Value"
          value={currency(market.metrics.typicalHomeValue)}
          animatedValue={market.metrics.typicalHomeValue}
          formatAnimatedValue={currency}
          trend={`YoY ${percent(market.metrics.homeGrowthYoY)}`}
          provenance={market.provenance?.typicalHomeValue}
        />
        <MetricCard
          label="Typical Monthly Rent"
          value={currency(market.metrics.typicalRent)}
          animatedValue={market.metrics.typicalRent}
          formatAnimatedValue={currency}
          trend={`YoY ${percent(market.metrics.rentGrowthYoY)}`}
          provenance={market.provenance?.typicalRent}
        />
        <MetricCard
          label="Rent-to-Price Ratio"
          value={percent(market.metrics.rentToPriceRatio)}
          animatedValue={market.metrics.rentToPriceRatio}
          formatAnimatedValue={percent}
          trend="Higher generally supports cash flow"
          provenance={market.provenance?.rentToPriceRatio}
        />
        <MetricCard
          label="Rent Burden"
          value={hasRentBurden ? percent(market.metrics.rentBurden) : 'Not available'}
          animatedValue={hasRentBurden ? market.metrics.rentBurden : undefined}
          formatAnimatedValue={hasRentBurden ? percent : undefined}
          trend={hasRentBurden ? 'Of renter income goes to rent; over 30% is burdened' : 'Pending Census ACS data'}
          provenance={hasRentBurden ? market.provenance?.rentBurden : undefined}
        />
        <MetricCard
          label="Rental Vacancy Rate"
          value={hasVacancy ? percent(market.metrics.vacancyRate) : 'Not available'}
          animatedValue={hasVacancy ? market.metrics.vacancyRate : undefined}
          formatAnimatedValue={hasVacancy ? percent : undefined}
          trend={hasVacancy ? 'Lower can indicate stronger rental demand' : 'Pending Census ACS data'}
          provenance={hasVacancy ? market.provenance?.vacancyRate : undefined}
        />
        <MetricCard
          label="Population"
          value={compactNumber(market.population)}
          animatedValue={market.population}
          formatAnimatedValue={compactNumber}
          trend="City population estimate"
          provenance={market.provenance?.population}
        />
      </section>

      {market.marketSpeed && market.dataCoverage?.marketSpeed ? (
        <section className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
            Market speed · {market.marketSpeed.metro} metro
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricCard
              label="Days to Pending"
              value={`${Math.round(market.marketSpeed.daysToPending)} days`}
              trend="Median time from listing to accepted offer"
              provenance={market.provenance?.daysToPending}
            />
            <MetricCard
              label="Listings With Price Cuts"
              value={percent(market.marketSpeed.priceCutShare)}
              trend="Higher means sellers are giving ground"
              provenance={market.provenance?.priceCutShare}
            />
            <MetricCard
              label="Sale-to-List Ratio"
              value={percent(market.marketSpeed.saleToListRatio)}
              trend="Above 100% means homes sell over asking"
              provenance={market.provenance?.saleToListRatio}
            />
          </div>
        </section>
      ) : null}

      <section className="grid gap-4 xl:grid-cols-2">
        <MarketHistoryChart marketId={market.id} />
        {hasPressureHistory && market.yearly ? (
          <YearlyPressureChart data={market.yearly} />
        ) : hasRentBurden && hasVacancy ? (
          <article className="flex min-h-72 items-center justify-center border border-white/10 bg-black p-6 text-center">
            <div className="max-w-sm">
              <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
                Market Pressure
              </p>
              <p className="mt-3 font-heading text-lg font-semibold text-white">
                Current snapshot only
              </p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-500">
                Rental vacancy {percent(market.metrics.vacancyRate)} / Rent burden{' '}
                {percent(market.metrics.rentBurden)}. The Census does not
                publish yearly figures for this city, so no trend is charted.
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
                Rental vacancy and rent burden are withheld until Census ACS data is loaded.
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

            {forecast.accuracy?.market.rentMape3m != null &&
            forecast.accuracy.market.homeValueMape3m != null ? (
              <p className="mt-3 text-xs leading-relaxed text-zinc-500">
                <span className="font-semibold text-zinc-300">Track record: </span>
                replayed on {market.city}'s history since{' '}
                {forecast.accuracy.backtestPeriod?.start.slice(0, 4)}, 3-month
                forecasts missed by {percent(forecast.accuracy.market.homeValueMape3m)}{' '}
                on home value and {percent(forecast.accuracy.market.rentMape3m)} on
                rent on average
                {forecast.accuracy.overall?.homeValue != null &&
                forecast.accuracy.overall.rent != null
                  ? ` (all markets: ${percent(forecast.accuracy.overall.homeValue)} and ${percent(forecast.accuracy.overall.rent)})`
                  : ''}
                .{' '}
                <Link to="/methodology" className="underline underline-offset-2 hover:text-zinc-300">
                  How this is measured
                </Link>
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
            to={calculatorLink(
              {
                purchasePrice: market.metrics.typicalHomeValue,
                expectedRentMonthly: market.metrics.typicalRent,
                // Leave the rate out so the calculator uses today's average.
                ...(market.dataCoverage?.propertyTax && market.propertyTaxRate
                  ? {
                      propertyTaxAnnual:
                        (market.metrics.typicalHomeValue * market.propertyTaxRate) / 100,
                    }
                  : {}),
                ...(hasVacancy ? { vacancyPercent: market.metrics.vacancyRate } : {}),
              },
              `${market.city}, ${market.state}`,
            )}
            className="inline-flex min-h-11 items-center justify-center rounded-[6px] border border-white/20 bg-white/5 px-4 py-2 font-semibold text-zinc-100"
          >
            Model in calculator
          </Link>
        </div>
      </section>
    </div>
  )
}
