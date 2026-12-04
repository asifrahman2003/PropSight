/**
 * File: src/components/explore/CompareTray.tsx
 * Author: Asifur Rahman
 * Purpose: Sticky tray for the markets picked to compare.
 */

import { X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { MAX_COMPARE } from '../../lib/compare'

type Props = {
  selected: { id: string; name: string }[]
  onRemove: (id: string) => void
  onClear: () => void
}

/** Sticky bottom bar that appears once at least one market is ticked. */
export function CompareTray({ selected, onRemove, onClear }: Props) {
  if (selected.length === 0) return null
  const canCompare = selected.length >= 2

  return (
    <div
      role="region"
      aria-label="Compare selection"
      data-compare-tray
      className="ps-sans sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-4 bg-ps-ink py-3.5 pl-6 pr-3.5 text-ps-dark-text shadow-[0_8px_24px_rgba(0,0,0,0.18)]"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="ps-mono text-xs uppercase tracking-[0.1em] text-[#B5B3AD]">
          Compare {selected.length} / {MAX_COMPARE}
        </span>
        {selected.map((market) => (
          <span key={market.id} className="flex items-center gap-1 border border-ps-muted py-1 pl-2.5 pr-1 text-sm">
            {market.name}
            <button
              type="button"
              aria-label={`Remove ${market.name}`}
              onClick={() => onRemove(market.id)}
              className="ps-focus flex h-7 w-7 items-center justify-center hover:text-white"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={onClear}
          className="ps-focus h-11 border border-ps-muted px-4 text-sm hover:border-ps-dark-text"
        >
          Clear
        </button>
        {canCompare ? (
          <Link
            to={`/compare?markets=${selected.map((market) => market.id).join(',')}`}
            className="ps-focus ps-sweep-accent flex h-11 items-center gap-2 bg-ps-accent px-5 text-sm font-semibold text-ps-ink"
          >
            Compare {selected.length} markets <span className="ps-arrow" aria-hidden="true">→</span>
          </Link>
        ) : (
          <span className="flex h-11 items-center px-3 text-sm text-ps-dark-muted">Pick one more to compare</span>
        )}
      </div>
    </div>
  )
}
