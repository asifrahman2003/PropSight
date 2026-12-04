import { animate, stagger, type JSAnimation } from 'animejs'
import {
  AlertTriangle,
  ArrowUpRight,
  Command,
  Loader2,
  Search,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAnimationSettings } from '../../context/animation'
import { marketsApi } from '../../services/marketsApi'
import type { MarketData, MarketsMetadata } from '../../types/market'
import { currency, percent } from '../../utils/formatters'

type MarketCommandPaletteProps = {
  open: boolean
  onClose: () => void
}

export const MarketCommandPalette = ({
  open,
  onClose,
}: MarketCommandPaletteProps) => {
  const [query, setQuery] = useState('')
  const [markets, setMarkets] = useState<MarketData[]>([])
  const [metadata, setMetadata] = useState<MarketsMetadata | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const motion = useAnimationSettings()
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose, open])

  useEffect(() => {
    if (!open) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 40)

    if (motion.reducedMotion) {
      if (overlayRef.current) overlayRef.current.style.opacity = '1'
      if (panelRef.current) {
        panelRef.current.style.opacity = '1'
        panelRef.current.style.transform = 'none'
      }

      return () => {
        window.clearTimeout(focusTimer)
        document.body.style.overflow = previousOverflow
      }
    }

    const animations: JSAnimation[] = []

    if (overlayRef.current) {
      animations.push(
        animate(overlayRef.current, {
          opacity: [0, 1],
          duration: motion.durations.palette,
          ease: motion.easings.soft,
        }),
      )
    }

    if (panelRef.current) {
      animations.push(
        animate(panelRef.current, {
          opacity: [0, 1],
          scale: [0.97, 1],
          translateY: [12, 0],
          duration: motion.durations.reveal,
          ease: motion.easings.emphasis,
        }),
      )
    }

    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = previousOverflow
      animations.forEach((runningAnimation) => runningAnimation.revert())
    }
  }, [motion, open])

  useEffect(() => {
    if (!open) return

    let cancelled = false

    const requestTimer = window.setTimeout(
      () => {
        marketsApi
          .listMarkets(query, { limit: 6 })
          .then(({ markets: nextMarkets, metadata: nextMetadata }) => {
            if (!cancelled) {
              setMarkets(nextMarkets)
              setMetadata(nextMetadata)
            }
          })
          .catch((requestError: unknown) => {
            if (!cancelled) {
              setError(
                requestError instanceof Error
                  ? requestError.message
                  : 'Unable to search markets.',
              )
              setMetadata(null)
            }
          })
          .finally(() => {
            if (!cancelled) {
              setLoading(false)
            }
          })
      },
      query ? 140 : 0,
    )

    return () => {
      cancelled = true
      window.clearTimeout(requestTimer)
    }
  }, [open, query])

  useEffect(() => {
    if (!open || motion.reducedMotion) return

    const rows = resultsRef.current?.querySelectorAll<HTMLElement>('.palette-row')
    if (!rows?.length) return

    const runningAnimation = animate(rows, {
      opacity: [0, 1],
      translateY: [8, 0],
      duration: motion.durations.palette,
      ease: motion.easings.standard,
      delay: stagger(motion.stagger.tight),
    })

    return () => {
      runningAnimation.revert()
    }
  }, [
    error,
    loading,
    markets.length,
    motion.durations.palette,
    motion.easings.standard,
    motion.reducedMotion,
    motion.stagger.tight,
    open,
    query,
  ])

  if (!open) return null

  const openMarket = (marketId: string) => {
    navigate(`/market/${marketId}`)
    onClose()
  }

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label="Market command search"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 opacity-0 backdrop-blur-md sm:px-4 sm:pt-20 md:pt-28"
    >
      <div
        ref={panelRef}
        className="flex h-[100dvh] w-full max-w-2xl flex-col overflow-hidden bg-[#050505] text-white opacity-0 shadow-[0_28px_120px_rgba(0,0,0,0.72)] sm:h-auto sm:max-h-[calc(100dvh-7rem)] sm:border sm:border-white/15"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">
            <Command className="h-3.5 w-3.5" />
            Market Command
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-white/10 text-zinc-500 transition hover:border-white/25 hover:text-white sm:h-8 sm:w-8"
            aria-label="Close market command search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="relative block border-b border-white/10">
          <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-600" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setLoading(true)
              setError(null)
              setMetadata(null)
            }}
            placeholder="Search Phoenix, Tucson, Dallas, Atlanta..."
            className="h-16 w-full bg-black pl-14 pr-5 font-heading text-base font-semibold text-white outline-none placeholder:text-zinc-700 sm:text-xl"
          />
        </label>

        <div ref={resultsRef} className="min-h-0 flex-1 overflow-y-auto sm:max-h-[52vh]">
          {!loading && !error && metadata ? (
            <div className="palette-row border-b border-white/10 px-5 py-3 text-xs text-zinc-500">
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  {metadata.totalMatches} match
                  {metadata.totalMatches === 1 ? '' : 'es'} across{' '}
                  {metadata.totalMarkets} tracked markets
                </span>
                {metadata.matchedFields.map((field) => (
                  <span
                    key={field}
                    className="rounded-full border border-white/10 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-zinc-400"
                  >
                    {field}
                  </span>
                ))}
                {metadata.hasMore ? (
                  <span className="text-amber-300">
                    Showing top {metadata.count}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {loading ? (
            <div className="palette-row flex items-center gap-3 px-5 py-6 text-sm text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin text-zinc-300" />
              Searching markets...
            </div>
          ) : null}

          {error ? (
            <div className="palette-row flex items-start gap-3 border-b border-white/10 px-5 py-5 text-sm text-red-200/80">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
              <div>
                <p className="font-medium text-red-100">Search failed</p>
                <p className="mt-1">{error}</p>
              </div>
            </div>
          ) : null}

          {!loading && !error && markets.length === 0 ? (
            <div className="palette-row px-5 py-8 text-sm text-zinc-500">
              No markets matched that search yet. Try a metro, city, or ZIP.
            </div>
          ) : null}

          {!loading && !error
            ? markets.map((market) => (
                <button
                  key={market.id}
                  type="button"
                  onClick={() => openMarket(market.id)}
                  className="palette-row group flex w-full items-center justify-between gap-3 border-b border-white/10 px-4 py-4 text-left transition hover:bg-white/5 sm:gap-4 sm:px-5"
                >
                  <div>
                    <p className="font-heading text-base font-semibold text-white sm:text-lg">
                      {market.city}, {market.state}
                    </p>
                    <p className="mt-1 text-xs text-zinc-500 sm:text-sm">
                      {market.metro} · {market.county}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-zinc-500">
                      {market.search?.matchedFields.map((field) => (
                        <span
                          key={field}
                          className="border border-white/10 px-2 py-1 font-mono uppercase tracking-wider text-zinc-400"
                        >
                          {field}
                        </span>
                      ))}
                      <span className="border border-white/10 px-2 py-1">
                        {currency(market.metrics.typicalHomeValue)}
                      </span>
                      <span className="border border-white/10 px-2 py-1">
                        Rent {currency(market.metrics.typicalRent)}
                      </span>
                      <span className="border border-white/10 px-2 py-1">
                        Yield {percent(market.metrics.rentToPriceRatio)}
                      </span>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-600 transition group-hover:text-white" />
                </button>
              ))
            : null}
        </div>

        <div className="mobile-safe-bottom flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-zinc-600">
          <span className="hidden sm:inline">Press Escape to close</span>
          <span>Search by city, metro, county, or ZIP</span>
        </div>
      </div>
    </div>
  )
}
