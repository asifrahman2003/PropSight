import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LeafletMarketMap } from '../components/map/LeafletMarketMap'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { SectionHeading } from '../components/shared/SectionHeading'
import { marketsApi } from '../services/marketsApi'
import type { MarketData } from '../types/market'
import { percent } from '../utils/formatters'

export const MarketMapPage = () => {
  const [markets, setMarkets] = useState<MarketData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let mounted = true

    const loadMapMarkets = async () => {
      setLoading(true)
      setError(null)

      try {
        const { markets: nextMarkets } = await marketsApi.listMarkets()

        if (mounted) {
          setMarkets(nextMarkets)
        }
      } catch (requestError) {
        if (mounted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load map markets.',
          )
        }
      } finally {
        if (mounted) {
          setLoading(false)
        }
      }
    }

    void loadMapMarkets()

    return () => {
      mounted = false
    }
  }, [reloadKey])

  return (
    <div className="space-y-7">
      <SectionHeading
        eyebrow="Market Map"
        title="Pan, zoom, and inspect live market markers"
        description="Leaflet now renders the market geo layer from the same `/markets` contract the Flask backend serves."
      />

      <section className="grid gap-4 lg:grid-cols-[1fr_360px]">
        {loading ? <LoadingState label="Loading map layer..." /> : null}

        {error ? (
          <ErrorState
            message={error}
            onRetry={() => setReloadKey((currentKey) => currentKey + 1)}
          />
        ) : null}

        {!loading && !error ? <LeafletMarketMap markets={markets} /> : null}

        <aside className="border border-white/10 bg-black">
          <div className="border-b border-white/10 p-4">
            <p className="font-heading text-lg font-semibold text-white">
              Market Layers
            </p>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500">
              Markers are powered by the same API-ready geo schema that can later
              expand into metro polygons and ZIP-level overlays.
            </p>
          </div>

          <div className="divide-y divide-white/10">
            {markets.map((market) => (
              <Link
                key={market.id}
                to={`/market/${market.id}`}
                className="grid grid-cols-[1fr_auto] gap-4 p-4 text-sm transition hover:bg-white/[0.03]"
              >
                <span>
                  <span className="block font-medium text-white">
                    {market.city}, {market.state}
                  </span>
                  <span className="mt-1 block font-mono text-xs text-zinc-500">
                    {market.geo.center.latitude.toFixed(3)},{' '}
                    {market.geo.center.longitude.toFixed(3)}
                  </span>
                </span>
                <span className="text-amber-300">
                  {percent(market.metrics.rentToPriceRatio)}
                </span>
              </Link>
            ))}
          </div>
        </aside>
      </section>
    </div>
  )
}
