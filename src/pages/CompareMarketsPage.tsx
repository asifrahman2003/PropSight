import { animate, stagger } from 'animejs'
import { useEffect, useState } from 'react'
import { useRef } from 'react'
import { ComparisonBarChart } from '../components/charts/ComparisonBarChart'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { SectionHeading } from '../components/shared/SectionHeading'
import { useAnimationSettings } from '../context/animation'
import { marketsApi } from '../services/marketsApi'
import type { MarketData } from '../types/market'
import { currency, percent } from '../utils/formatters'

const MAX_SELECTION = 4
// With hundreds of markets, show the largest few until the user types.
const DEFAULT_CHOICES = 16

const matchesFilter = (market: MarketData, filter: string) => {
  const text = filter.trim().toLowerCase().replace(/\bst\.?\s+/g, 'saint ')
  return `${market.city} ${market.state}`.toLowerCase().includes(text)
}

export const CompareMarketsPage = () => {
  const [selectedMarketIds, setSelectedMarketIds] = useState<string[]>([
    'phoenix-az',
    'dallas-tx',
  ])
  const [availableMarkets, setAvailableMarkets] = useState<MarketData[]>([])
  const [filter, setFilter] = useState('')
  const [selectedMarkets, setSelectedMarkets] = useState<MarketData[]>([])
  const [loadingMarkets, setLoadingMarkets] = useState(true)
  const [loadingComparison, setLoadingComparison] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const tableBodyRef = useRef<HTMLTableSectionElement | null>(null)
  const motion = useAnimationSettings()

  useEffect(() => {
    let cancelled = false

    const loadAvailableMarkets = async () => {
      setLoadingMarkets(true)
      setError(null)

      try {
        const { markets } = await marketsApi.listMarkets()

        if (!cancelled) {
          setAvailableMarkets(markets)
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load markets.',
          )
        }
      } finally {
        if (!cancelled) {
          setLoadingMarkets(false)
        }
      }
    }

    void loadAvailableMarkets()

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  useEffect(() => {
    let cancelled = false

    const loadComparison = async () => {
      if (selectedMarketIds.length < 2) {
        setSelectedMarkets([])
        setLoadingComparison(false)
        setError(null)
        return
      }

      setLoadingComparison(true)
      setError(null)

      try {
        const { markets } = await marketsApi.compareMarkets({
          marketIds: selectedMarketIds,
        })

        if (!cancelled) {
          setSelectedMarkets(markets)
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to compare markets.',
          )
        }
      } finally {
        if (!cancelled) {
          setLoadingComparison(false)
        }
      }
    }

    void loadComparison()

    return () => {
      cancelled = true
    }
  }, [selectedMarketIds, reloadKey])

  useEffect(() => {
    const runRowAnimation = () => {
      if (!tableBodyRef.current || motion.reducedMotion) {
        return
      }

      const rows = tableBodyRef.current.querySelectorAll('tr')

      const animation = animate(rows, {
        opacity: [0, 1],
        translateY: [8, 0],
        duration: motion.durations.reveal,
        delay: stagger(motion.stagger.tight),
        ease: motion.easings.standard,
      })

      return () => {
        animation.revert()
      }
    }

    return runRowAnimation()
  }, [motion, selectedMarkets])

  const toggleSelected = (marketId: string) => {
    setSelectedMarketIds((currentState) => {
      if (currentState.includes(marketId)) {
        return currentState.filter((id) => id !== marketId)
      }

      if (currentState.length >= MAX_SELECTION) {
        return currentState
      }

      return [...currentState, marketId]
    })
  }

  return (
    <div className="min-w-0 space-y-7">
      <SectionHeading
        eyebrow="Market Comparison"
        title="Compare up to four markets"
        description="Line up yield, growth, rent burden, and rental vacancy metrics to spot stronger rental and investment setups."
      />

      <section className="border border-white/10 bg-black p-4 sm:p-5">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-zinc-500">
            Select between 2 and 4 markets
          </p>
          <input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={`Find a city (${availableMarkets.length} markets)`}
            aria-label="Filter markets"
            className="h-10 w-full rounded-[6px] border border-white/15 bg-black px-3 text-sm text-white placeholder:text-zinc-600 focus:border-white/40 focus:outline-none sm:w-72"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            // Selected markets always stay visible so they can be removed.
            ...availableMarkets.filter((market) => selectedMarketIds.includes(market.id)),
            ...availableMarkets
              .filter(
                (market) =>
                  !selectedMarketIds.includes(market.id) &&
                  (filter ? matchesFilter(market, filter) : true),
              )
              .slice(0, filter ? 40 : DEFAULT_CHOICES),
          ].map((market) => {
            const selected = selectedMarketIds.includes(market.id)
            const disabled = !selected && selectedMarketIds.length >= MAX_SELECTION

            return (
              <button
                key={market.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleSelected(market.id)}
                className={[
                  'min-h-11 rounded-[6px] border px-3 py-2 text-sm font-medium transition',
                  selected
                    ? 'border-white bg-white text-black'
                    : 'border-white/20 bg-white/5 text-zinc-300 hover:border-white/40 hover:text-white',
                  disabled ? 'cursor-not-allowed opacity-50' : '',
                ].join(' ')}
              >
                {market.city}, {market.state}
              </button>
            )
          })}
        </div>
      </section>

      {loadingMarkets || loadingComparison ? (
        <LoadingState label="Loading comparison data..." />
      ) : null}

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => setReloadKey((currentKey) => currentKey + 1)}
        />
      ) : null}

      {!loadingMarkets && !loadingComparison && !error && selectedMarkets.length >= 2 ? (
        <>
          <ComparisonBarChart markets={selectedMarkets} />

          <section className="thin-scrollbar max-w-full overflow-x-auto border border-white/10 bg-black">
            <table className="min-w-[760px] text-left text-sm text-zinc-300">
              <thead>
                <tr className="text-xs uppercase text-zinc-500">
                  <th className="sticky left-0 z-10 bg-black px-3 py-3">Market</th>
                  <th className="px-3 py-3">Home Value</th>
                  <th className="px-3 py-3">Typical Rent</th>
                  <th className="px-3 py-3">Home Growth</th>
                  <th className="px-3 py-3">Rent Growth</th>
                  <th className="px-3 py-3">Rent/Price</th>
                  <th className="px-3 py-3">Rental Vacancy</th>
                  <th className="px-3 py-3">Rent Burden</th>
                </tr>
              </thead>
              <tbody ref={tableBodyRef}>
                {selectedMarkets.map((market) => (
                  <tr key={market.id} className="border-t border-white/10">
                    <td className="sticky left-0 z-10 bg-black px-3 py-3 font-semibold text-white">
                      {market.city}, {market.state}
                    </td>
                    <td className="px-3 py-3">
                      {currency(market.metrics.typicalHomeValue)}
                    </td>
                    <td className="px-3 py-3">
                      {currency(market.metrics.typicalRent)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={
                          market.metrics.homeGrowthYoY < 0
                            ? 'text-rose-300'
                            : 'text-emerald-300'
                        }
                      >
                        {market.metrics.homeGrowthYoY > 0 ? '+' : ''}
                        {percent(market.metrics.homeGrowthYoY)}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={
                          market.metrics.rentGrowthYoY < 0
                            ? 'text-rose-300'
                            : 'text-emerald-300'
                        }
                      >
                        {market.metrics.rentGrowthYoY > 0 ? '+' : ''}
                        {percent(market.metrics.rentGrowthYoY)}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      {percent(market.metrics.rentToPriceRatio)}
                    </td>
                    <td className="px-3 py-3">
                      {market.dataCoverage?.vacancyRate === false
                        ? 'Not available'
                        : percent(market.metrics.vacancyRate)}
                    </td>
                    <td className="px-3 py-3">
                      {market.dataCoverage?.rentBurden === false
                        ? 'Not available'
                        : percent(market.metrics.rentBurden)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : null}

      {!loadingMarkets && !loadingComparison && !error && selectedMarkets.length < 2 ? (
        <div className="rounded-[8px] border border-dashed border-white/20 bg-black p-8 text-center text-sm text-zinc-400">
          Select at least two markets to compare.
        </div>
      ) : null}
    </div>
  )
}
