import { useEffect, useState } from 'react'
import { MarketCard } from '../components/market/MarketCard'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { SectionHeading } from '../components/shared/SectionHeading'
import { useWatchlist } from '../context/watchlist'
import { marketsApi } from '../services/marketsApi'
import type { MarketData } from '../types/market'

export const SavedMarketsDashboardPage = () => {
  const {
    isSaved,
    toggleSavedMarket,
    savedMarketsError,
    reloadSavedMarkets,
  } = useWatchlist()
  const [markets, setMarkets] = useState<MarketData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    const loadSavedMarkets = async () => {
      setLoading(true)
      setError(null)

      try {
        const { markets: nextMarkets } = await marketsApi.getSavedMarkets()

        if (!cancelled) {
          setMarkets(nextMarkets ?? [])
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load saved markets.',
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadSavedMarkets()

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  return (
    <div className="space-y-7">
      <SectionHeading
        eyebrow="Saved Markets"
        title="Your watchlist dashboard"
        description="Track the markets you want to monitor and jump back into detailed trend analysis quickly."
      />

      {loading ? <LoadingState label="Loading saved markets..." /> : null}

      {error ? (
        <ErrorState
          message={savedMarketsError ?? error}
          onRetry={() => {
            reloadSavedMarkets()
            setReloadKey((currentKey) => currentKey + 1)
          }}
        />
      ) : null}

      {!loading && !error && markets.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-white/20 bg-black p-10 text-center text-sm text-zinc-400">
          You have no saved markets yet. Add cities from Explore or Market Details.
        </div>
      ) : null}

      {!loading && !error && markets.length > 0 ? (
        <div className="grid border-t border-l border-white/10 md:grid-cols-2">
          {markets.map((market) => (
            <div key={market.id} className="border-r border-b border-white/10 p-4">
              <MarketCard
                market={market}
                saved={isSaved(market.id)}
                onToggleSaved={(marketId) => {
                  toggleSavedMarket(marketId)
                  setMarkets((currentMarkets) =>
                    currentMarkets.filter(
                      (currentMarket) => currentMarket.id !== marketId,
                    ),
                  )
                }}
              />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
