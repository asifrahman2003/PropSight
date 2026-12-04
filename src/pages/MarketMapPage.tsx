import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LeafletMarketMap } from '../components/map/LeafletMarketMap'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { SectionHeading } from '../components/shared/SectionHeading'
import { marketsApi } from '../services/marketsApi'
import type { MarketData } from '../types/market'
import {
  mapMetricLayerOptions,
  mapMetricLayers,
  type MapMetricLayer,
} from '../utils/mapLayers'

export const MarketMapPage = () => {
  const [markets, setMarkets] = useState<MarketData[]>([])
  const [metricLayer, setMetricLayer] =
    useState<MapMetricLayer>('rentToPriceRatio')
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
        description="Explore yield, rent growth, rental vacancy, and rent burden across U.S. housing markets."
      />

      <section className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        {loading ? <LoadingState label="Loading map layer..." /> : null}

        {error ? (
          <ErrorState
            message={error}
            onRetry={() => setReloadKey((currentKey) => currentKey + 1)}
          />
        ) : null}

        {!loading && !error ? (
          <>
            <div className="min-w-0 space-y-3 lg:hidden">
              <div className="thin-scrollbar flex gap-2 overflow-x-auto pb-1">
                {mapMetricLayerOptions.map((layer) => {
                  const selected = layer.key === metricLayer

                  return (
                    <button
                      key={layer.key}
                      type="button"
                      onClick={() => setMetricLayer(layer.key)}
                      className={[
                        'min-h-11 shrink-0 rounded-[6px] border px-3 text-left text-xs transition',
                        selected
                          ? 'border-white bg-white text-black'
                          : 'border-white/10 bg-black text-zinc-400',
                      ].join(' ')}
                    >
                      <span className="font-semibold">{layer.label}</span>
                    </button>
                  )
                })}
              </div>
              <p className="text-xs leading-relaxed text-zinc-500">
                <span className="font-semibold text-zinc-300">
                  {mapMetricLayers[metricLayer].label}:
                </span>{' '}
                {mapMetricLayers[metricLayer].description}
              </p>
            </div>
            <LeafletMarketMap markets={markets} metricLayer={metricLayer} />
          </>
        ) : null}

        <aside className="min-w-0 border border-white/10 bg-black">
          <div className="hidden border-b border-white/10 p-4 lg:block">
            <p className="font-heading text-lg font-semibold text-white">
              Market Layers
            </p>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500">
              Toggle marker styling across yield, growth, rental vacancy, and
              rent burden.
            </p>
          </div>

          <div className="hidden grid-cols-2 gap-2 border-b border-white/10 p-4 lg:grid">
            {mapMetricLayerOptions.map((layer) => {
              const selected = layer.key === metricLayer

              return (
                <button
                  key={layer.key}
                  type="button"
                  onClick={() => setMetricLayer(layer.key)}
                  className={[
                    'rounded-[6px] border px-3 py-2 text-left text-xs transition',
                    selected
                      ? 'border-white bg-white text-black'
                      : 'border-white/10 bg-white/5 text-zinc-400 hover:border-white/25 hover:text-white',
                  ].join(' ')}
                >
                  <span className="block font-semibold">{layer.label}</span>
                  <span className="mt-1 block opacity-70">{layer.shortLabel}</span>
                </button>
              )
            })}
          </div>

          <div className="hidden border-b border-white/10 p-4 lg:block">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
              Active Layer
            </p>
            <p className="mt-2 font-heading text-lg font-semibold text-white">
              {mapMetricLayers[metricLayer].label}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500">
              {mapMetricLayers[metricLayer].description}
            </p>
          </div>

          {/* Hundreds of markets: scroll inside a box about as tall as the map. */}
          <div className="thin-scrollbar max-h-[420px] divide-y divide-white/10 overflow-y-auto lg:max-h-[520px]">
            <div className="border-b border-white/10 p-4 lg:hidden">
              <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
                Tracked Markets
              </p>
            </div>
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
                  {mapMetricLayers[metricLayer].isAvailable(market)
                    ? mapMetricLayers[metricLayer].formatValue(
                        mapMetricLayers[metricLayer].getValue(market),
                      )
                    : '—'}
                </span>
              </Link>
            ))}
          </div>
        </aside>
      </section>
    </div>
  )
}
