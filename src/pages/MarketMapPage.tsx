/**
 * File: src/pages/MarketMapPage.tsx
 * Author: Asifur Rahman
 * Purpose: Map page: every market on a map with a ranked list.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { LeafletMarketMap } from '../components/map/LeafletMarketMap'
import { ErrorState, LoadingState } from '../components/shared/AsyncState'
import { PageHeader } from '../components/ui/primitives'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { marketsApi } from '../services/marketsApi'
import type { MarketSummary } from '../types/market'
import { BAND_COLORS, mapMetricLayerOptions, mapMetricLayers, type MapMetricLayer } from '../utils/mapLayers'

const fmtCoord = (value: number) => (value < 0 ? `−${Math.abs(value).toFixed(2)}` : value.toFixed(2))

export const MarketMapPage = () => {
  useDocumentTitle('Market map')
  const [markets, setMarkets] = useState<MarketSummary[]>([])
  const [metricLayer, setMetricLayer] = useState<MapMetricLayer>('rentToPriceRatio')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const listRef = useRef<HTMLOListElement | null>(null)
  const layer = mapMetricLayers[metricLayer]

  useEffect(() => {
    let cancelled = false

    marketsApi
      .listMarkets()
      .then(({ markets: next }) => {
        if (cancelled) return
        setMarkets(next)
        setError(null)
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Unable to load map markets.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  // Highest value first; cities without data for this layer go last.
  const ranked = useMemo(
    () =>
      [...markets].sort((a, b) => {
        const aOk = layer.isAvailable(a)
        const bOk = layer.isAvailable(b)
        if (aOk !== bOk) return aOk ? -1 : 1
        return layer.getValue(b) - layer.getValue(a)
      }),
    [markets, layer],
  )

  // Keep the selected row in view when it is picked on the map.
  useEffect(() => {
    if (!selectedId) return
    listRef.current?.querySelector(`[data-id="${CSS.escape(selectedId)}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [selectedId])

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        eyebrow="Market map"
        title="Every market, plotted."
        lede="Pan, zoom and switch layers to see yield, rent growth, rental vacancy and rent-to-income across U.S. markets."
      />

      {error ? <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} /> : null}
      {loading ? <LoadingState label="Loading map layer" rows={8} /> : null}

      {!loading && !error ? (
        <div className="flex flex-col border border-ps-ink bg-ps-surface lg:flex-row">
          {/* Map */}
          <div className="flex min-w-0 flex-1 flex-col lg:border-r lg:border-ps-ink">
            {/* Two by two on phones, one row from tablet up. */}
            <div className="border-b border-ps-ink p-3">
              <div role="group" aria-label="Map layer" className="grid grid-cols-2 border border-ps-ink sm:inline-flex sm:w-max">
                {mapMetricLayerOptions.map((option, index) => (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={option.key === metricLayer}
                    onClick={() => setMetricLayer(option.key)}
                    className={[
                      'ps-focus h-11 whitespace-nowrap px-4 text-sm sm:h-10',
                      index % 2 === 1 ? 'border-l border-ps-line' : '',
                      index >= 2 ? 'border-t border-ps-line sm:border-t-0' : '',
                      index === 2 ? 'sm:border-l' : '',
                      option.key === metricLayer ? 'bg-ps-ink font-semibold text-white' : 'bg-ps-surface text-ps-ink-2',
                    ].join(' ')}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative flex-1">
              <LeafletMarketMap markets={markets} metricLayer={metricLayer} selectedId={selectedId} onSelect={setSelectedId} />
              <div className="absolute bottom-3 left-3 z-[500] border border-ps-ink bg-ps-field px-3.5 py-3">
                <div className="ps-mono mb-2 text-[11px] uppercase tracking-[0.1em]">{layer.label}</div>
                <ul className="flex flex-col gap-1.5">
                  {layer.bandLabels.map((label, index) => (
                    <li key={label} className="flex items-center gap-2 text-[13px]">
                      <span aria-hidden="true" className="h-3 w-3 border border-ps-ink" style={{ background: BAND_COLORS[index] }} />
                      {label}
                    </li>
                  ))}
                  <li className="flex items-center gap-2 text-[13px] text-ps-muted">
                    <span aria-hidden="true" className="h-3 w-3 border border-ps-line-strong bg-white" />
                    No data
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <aside className="flex min-w-0 flex-col lg:w-[360px]">
            <div className="border-b border-ps-ink px-5 py-4">
              <div className="ps-eyebrow text-[11px]">Active layer</div>
              <div className="mt-1 text-xl font-semibold">{layer.label}</div>
              <p className="mt-1.5 text-sm leading-normal text-ps-ink-2">{layer.description}</p>
            </div>
            <div className="ps-mono flex justify-between border-b border-ps-line px-5 py-2.5 text-[11px] uppercase tracking-[0.1em] text-ps-muted">
              <span>Rank · Market</span>
              <span>Value ↓</span>
            </div>
            <ol ref={listRef} className="thin-scrollbar max-h-[420px] overflow-y-auto lg:max-h-[600px] lg:flex-1">
              {ranked.map((market, index) => {
                const available = layer.isAvailable(market)
                const selected = market.id === selectedId
                return (
                  <li key={market.id} data-id={market.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(market.id)}
                      aria-pressed={selected}
                      className={`ps-focus grid w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-2 border-b border-ps-line px-5 py-3 text-left ${
                        selected ? 'bg-ps-field shadow-[inset_3px_0_0_var(--ps-accent)]' : 'hover:bg-ps-field'
                      }`}
                    >
                      <span className="ps-mono text-xs text-ps-muted">{String(index + 1).padStart(3, '0')}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">
                          {market.city}, {market.state}
                        </span>
                        <span className="ps-mono block text-[11px] text-ps-muted">
                          {fmtCoord(market.geo.center.latitude)}, {fmtCoord(market.geo.center.longitude)}
                        </span>
                      </span>
                      <span className={`ps-mono text-sm ${available ? '' : 'text-ps-muted'}`}>
                        {available ? layer.formatValue(layer.getValue(market)) : 'n/a'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
            <div className="ps-mono border-t border-ps-line px-5 py-2.5 text-[11px] text-ps-muted">
              {ranked.length} markets · scroll for more · select one to find it on the map
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  )
}
