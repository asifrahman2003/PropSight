import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MarketCard } from '../components/market/MarketCard'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { SectionHeading } from '../components/shared/SectionHeading'
import { useAuth } from '../context/auth'
import { useWatchlist } from '../context/watchlist'
import { hasApiBaseUrl } from '../services/apiClient'
import { marketsApi } from '../services/marketsApi'
import type { MarketData } from '../types/market'

export const SavedMarketsDashboardPage = () => {
  const {
    savedMarketIds,
    isSaved,
    toggleSavedMarket,
    loadingSavedMarkets,
    savedMarketsError,
    reloadSavedMarkets,
  } = useWatchlist()
  const { user } = useAuth()
  const [markets, setMarkets] = useState<MarketData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const combinedError = savedMarketsError ?? error

  useEffect(() => {
    let cancelled = false

    const loadSavedMarkets = async () => {
      if (loadingSavedMarkets) return

      if (savedMarketIds.length === 0) {
        setMarkets([])
        setLoading(false)
        setError(null)
        return
      }

      setLoading(true)
      setError(null)

      try {
        const marketResponses = await Promise.all(
          savedMarketIds.map((marketId) => marketsApi.getMarket(marketId)),
        )

        if (!cancelled) {
          setMarkets(marketResponses.map(({ market }) => market))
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
  }, [loadingSavedMarkets, reloadKey, savedMarketIds])

  return (
    <div className="space-y-7">
      <SectionHeading
        eyebrow="Saved Markets"
        title="Your watchlist dashboard"
        description="Track the markets you want to monitor and jump back into detailed trend analysis quickly."
      />

      {hasApiBaseUrl && !user ? (
        <div className="flex flex-col gap-4 border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-white">Guest watchlist</p>
            <p className="mt-1 text-sm leading-relaxed text-zinc-500">
              These markets are saved on this device. Sign in to sync them to
              your PropSight account.
            </p>
          </div>
          <Link
            to="/login"
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[6px] bg-white px-4 text-sm font-semibold text-black"
          >
            Sign in to sync
          </Link>
        </div>
      ) : null}

      {loading || loadingSavedMarkets ? (
        <LoadingState label="Loading saved markets..." />
      ) : null}

      {combinedError ? (
        <ErrorState
          message={combinedError}
          onRetry={() => {
            reloadSavedMarkets()
            setReloadKey((currentKey) => currentKey + 1)
          }}
        />
      ) : null}

      {!loading && !loadingSavedMarkets && !combinedError && markets.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-white/20 bg-black p-6 text-center text-sm text-zinc-400 sm:p-10">
          You have no saved markets yet. Add cities from Explore or Market Details.
        </div>
      ) : null}

      {!loading && !loadingSavedMarkets && !combinedError && markets.length > 0 ? (
        <div className="grid border-t border-l border-white/10 md:grid-cols-2">
          {markets.map((market) => (
            <div key={market.id} className="border-r border-b border-white/10 p-2.5 sm:p-4">
              <MarketCard
                market={market}
                saved={isSaved(market.id)}
                onToggleSaved={toggleSavedMarket}
              />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
