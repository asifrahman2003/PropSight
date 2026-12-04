/**
 * File: src/components/market/MarketCommandPalette.tsx
 * Author: Asifur Rahman
 * Purpose: Search popup (Cmd/Ctrl+K) for jumping to any market.
 */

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
import type { MarketSummary, MarketsMetadata } from '../../types/market'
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
  const [markets, setMarkets] = useState<MarketSummary[]>([])
  const [metadata, setMetadata] = useState<MarketsMetadata | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const motion = useAnimationSettings()
  const navigate = useNavigate()

  // Escape closes the palette. The listener only exists while it is open.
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

  // On open: lock page scrolling behind the modal, focus the search box after
  // a short delay (once the panel has mounted), and play the entrance
  // animation. The cleanup restores the previous overflow value and reverts
  // any animation so a quick reopen starts from a clean state.
  useEffect(() => {
    if (!open) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 40)

    // Elements start at opacity 0 in their class names, so reduced motion
    // must make them visible directly instead of animating.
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

  // Search as the user types. Typed queries are debounced by 140 ms; the
  // empty query on open fires straight away. The cancelled flag drops
  // responses for a query the user has already typed past.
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

  // Stagger the result rows in each time the result set changes.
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
        // Close only on a click on the backdrop itself, not inside the panel.
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-ps-ink/60 opacity-0 sm:px-4 sm:pt-20 md:pt-28"
    >
      <div
        ref={panelRef}
        className="ps-sans flex h-[100dvh] w-full max-w-2xl flex-col overflow-hidden bg-ps-surface text-ps-ink opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.18)] sm:h-auto sm:max-h-[calc(100dvh-7rem)] sm:border sm:border-ps-ink"
      >
        <div className="flex items-center justify-between border-b border-ps-ink px-4 py-3">
          <div className="ps-mono flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-ps-muted">
            <Command className="h-3.5 w-3.5" />
            Market Command
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ps-focus inline-flex h-11 w-11 items-center justify-center border border-ps-line-strong text-ps-ink hover:border-ps-ink sm:h-9 sm:w-9"
            aria-label="Close market command search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="relative block border-b border-ps-ink bg-ps-field">
          <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ps-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              // Show the loading state at once, before the debounced request runs.
              setQuery(event.target.value)
              setLoading(true)
              setError(null)
              setMetadata(null)
            }}
            placeholder="Search Phoenix, Tucson, Dallas, Atlanta..."
            className="h-16 w-full bg-transparent pl-14 pr-5 text-base font-medium text-ps-ink outline-none placeholder:text-ps-muted sm:text-xl"
          />
        </label>

        <div ref={resultsRef} className="min-h-0 flex-1 overflow-y-auto sm:max-h-[52vh]">
          {/* Match summary: total hits and which fields (city, metro, ZIP...) matched. */}
          {!loading && !error && metadata ? (
            <div className="palette-row border-b border-ps-line px-5 py-3 text-xs text-ps-muted">
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  {metadata.totalMatches} match
                  {metadata.totalMatches === 1 ? '' : 'es'} across{' '}
                  {metadata.totalMarkets} tracked markets
                </span>
                {metadata.matchedFields.map((field) => (
                  <span
                    key={field}
                    className="ps-mono border border-ps-line-strong px-2 py-0.5 text-[11px] uppercase tracking-wider text-ps-ink-2"
                  >
                    {field}
                  </span>
                ))}
                {metadata.hasMore ? (
                  <span className="font-medium text-ps-ink">
                    Showing top {metadata.count}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {loading ? (
            <div className="palette-row flex items-center gap-3 px-5 py-6 text-sm text-ps-muted">
              <Loader2 className="h-4 w-4 animate-spin text-ps-accent" />
              Searching markets...
            </div>
          ) : null}

          {error ? (
            <div className="palette-row flex items-start gap-3 border-b border-ps-line px-5 py-5 text-sm text-ps-neg">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ps-neg" />
              <div>
                <p className="font-semibold">Search failed</p>
                <p className="mt-1">{error}</p>
              </div>
            </div>
          ) : null}

          {!loading && !error && markets.length === 0 ? (
            <div className="palette-row px-5 py-8 text-sm text-ps-ink-2">
              No markets matched that search yet. Try a metro, city, or ZIP.
            </div>
          ) : null}

          {/* Result rows: rent-to-price ratio is labelled "Yield" here. */}
          {!loading && !error
            ? markets.map((market) => (
                <button
                  key={market.id}
                  type="button"
                  onClick={() => openMarket(market.id)}
                  className="palette-row ps-focus group flex w-full items-center justify-between gap-3 border-b border-ps-line px-4 py-4 text-left hover:bg-ps-field sm:gap-4 sm:px-5"
                >
                  <div>
                    <p className="text-base font-semibold text-ps-ink sm:text-lg">
                      {market.city}, {market.state}
                    </p>
                    <p className="mt-1 text-xs text-ps-muted sm:text-sm">
                      {market.metro} · {market.county}
                    </p>
                    <div className="ps-mono mt-3 flex flex-wrap gap-2 text-xs text-ps-ink-2">
                      {market.search?.matchedFields.map((field) => (
                        <span
                          key={field}
                          className="border border-ps-line-strong px-2 py-1 uppercase tracking-wider text-ps-muted"
                        >
                          {field}
                        </span>
                      ))}
                      <span className="border border-ps-line-strong px-2 py-1">
                        {currency(market.metrics.typicalHomeValue)}
                      </span>
                      <span className="border border-ps-line-strong px-2 py-1">
                        Rent {currency(market.metrics.typicalRent)}
                      </span>
                      <span className="border border-ps-line-strong px-2 py-1">
                        Yield {percent(market.metrics.rentToPriceRatio)}
                      </span>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-ps-muted transition group-hover:text-ps-ink" />
                </button>
              ))
            : null}
        </div>

        <div className="mobile-safe-bottom ps-mono flex items-center justify-between border-t border-ps-line px-4 py-3 text-xs text-ps-muted">
          <span className="hidden sm:inline">Press Escape to close</span>
          <span>Search by city, metro, county, or ZIP</span>
        </div>
      </div>
    </div>
  )
}
