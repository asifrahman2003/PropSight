import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MarketCard } from '../components/market/MarketCard'
import { MarketSearch } from '../components/market/MarketSearch'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { SectionHeading } from '../components/shared/SectionHeading'
import { useWatchlist } from '../context/watchlist'
import { marketsApi } from '../services/marketsApi'
import type { MarketData } from '../types/market'

export const ExploreMarketsPage = () => {
  const [searchParams] = useSearchParams()
  const initialQuery = searchParams.get('q') ?? ''
  const [query, setQuery] = useState(initialQuery)
  const [markets, setMarkets] = useState<MarketData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const { isSaved, toggleSavedMarket } = useWatchlist()

  useEffect(() => {
    let cancelled = false

    const loadMarkets = async () => {
      setLoading(true)
      setError(null)

      try {
        const { markets: nextMarkets } = await marketsApi.listMarkets(query)

        if (!cancelled) {
          setMarkets(nextMarkets)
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
          setLoading(false)
        }
      }
    }

    void loadMarkets()

    return () => {
      cancelled = true
    }
  }, [query, reloadKey])

  return (
    <section className="space-y-7">
      <SectionHeading
        eyebrow="Market Search"
        title="Explore U.S. Markets"
        description="Search by city, metro, county, or ZIP code and drill into trends, affordability pressure, and investment potential."
      />

      <div className="border border-white/10 bg-black p-3 sm:p-4 md:p-5">
        <MarketSearch query={query} onQueryChange={setQuery} />
      </div>

      <p className="text-sm text-zinc-500">
        Showing <span className="font-semibold text-white">{markets.length}</span>{' '}
        market{markets.length === 1 ? '' : 's'}
      </p>

      {loading ? <LoadingState label="Loading markets..." /> : null}

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => setReloadKey((currentKey) => currentKey + 1)}
        />
      ) : null}

      {!loading && !error ? (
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

      {!loading && !error && markets.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-white/20 bg-black p-6 text-center text-sm text-zinc-400 sm:p-10">
          No markets matched your search. Try a nearby metro or county.
        </div>
      ) : null}
    </section>
  )
}
