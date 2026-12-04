/**
 * File: src/components/home/MarketCard.tsx
 * Author: Asifur Rahman
 * Purpose: Market summary card used on the home and Explore pages.
 */

import { ArrowRight, Bookmark } from 'lucide-react'
import { Link } from 'react-router-dom'
import { changeColor, fmtChange, fmtPct, fmtUSD } from '../../lib/format'
import type { MarketSummary } from '../../types/market'

/** Upper end of the rent-to-price gauge, in %. */
const GAUGE_MAX = 10

type Props = {
  market: MarketSummary
  /** 1-based position, shown as "MKT-01". */
  index?: number
  saved?: boolean
  onToggleSave?: (id: string) => void
}

export function HomeMarketCard({ market, index, saved, onToggleSave }: Props) {
  const { metrics } = market
  const gauge = Math.max(0, Math.min(100, (metrics.rentToPriceRatio / GAUGE_MAX) * 100))
  const name = `${market.city}, ${market.state}`

  return (
    <article className="flex w-full min-w-0 flex-col border border-ps-ink bg-ps-surface">
      <div className="ps-mono flex items-center justify-between border-b border-ps-line py-2.5 pl-5 pr-2.5 text-xs tracking-[0.1em] text-ps-muted">
        <span>
          {index !== undefined ? `MKT-${String(index).padStart(2, '0')} · ` : ''}
          {market.state}
        </span>
        {onToggleSave ? (
          <button
            type="button"
            aria-label={`${saved ? 'Remove' : 'Save'} ${name}`}
            aria-pressed={Boolean(saved)}
            onClick={() => onToggleSave(market.id)}
            className="ps-focus flex h-11 w-11 items-center justify-center border border-ps-line-strong text-ps-ink hover:border-ps-ink"
          >
            <Bookmark size={18} aria-hidden="true" fill={saved ? '#FF5A1F' : 'none'} />
          </button>
        ) : null}
      </div>

      {/* min-h keeps the cards the same height when a metro name wraps */}
      <div className="min-h-[104px] px-5 pb-4 pt-5">
        <h3 className="mb-1.5 text-[26px] font-semibold tracking-[-0.02em]">{name}</h3>
        <p className="line-clamp-2 text-sm text-ps-muted">{market.metro} metro</p>
      </div>

      <dl className="grid grid-cols-2 border-t border-ps-line">
        <Cell label="Home value" value={fmtUSD(metrics.typicalHomeValue)} className="border-b border-r" />
        <Cell label="Typical rent" value={fmtUSD(metrics.typicalRent)} className="border-b" />
        <Cell
          label="Home growth YoY"
          value={fmtChange(metrics.homeGrowthYoY)}
          valueClass={changeColor(metrics.homeGrowthYoY)}
          className="border-r"
        />
        <Cell label="Rent-to-price" value={fmtPct(metrics.rentToPriceRatio)} />
      </dl>

      <div className="flex flex-col gap-1.5 px-5 pb-5 pt-1">
        <div
          className="h-2 bg-ps-track"
          role="meter"
          aria-label={`Rent-to-price on a 0 to ${GAUGE_MAX} percent scale`}
          aria-valuemin={0}
          aria-valuemax={GAUGE_MAX}
          aria-valuenow={metrics.rentToPriceRatio}
        >
          <div className="h-2 bg-ps-accent" style={{ width: `${gauge}%` }} />
        </div>
        <div className="ps-mono flex justify-between text-[11px] text-ps-muted">
          <span>0%</span>
          <span>Annual rent ÷ price</span>
          <span>{GAUGE_MAX}%</span>
        </div>
      </div>

      <Link
        to={`/market/${market.id}`}
        className="ps-focus mt-auto flex h-[52px] items-center justify-between border-t border-ps-ink px-5 font-medium ps-sweep"
      >
        Open market dashboard
        <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </article>
  )
}

function Cell({
  label,
  value,
  className = '',
  valueClass = '',
}: {
  label: string
  value: string
  className?: string
  valueClass?: string
}) {
  return (
    <div className={`border-ps-line px-5 py-4 ${className}`}>
      <dt className="ps-mono text-[11px] uppercase tracking-[0.08em] text-ps-muted">{label}</dt>
      <dd className={`ps-mono mt-1.5 text-[22px] ${valueClass}`}>{value}</dd>
    </div>
  )
}

/** Same footprint as the card, shown while markets load. */
export function MarketCardSkeleton() {
  return (
    <div aria-hidden="true" className="flex h-[452px] animate-pulse flex-col border border-ps-line-strong bg-ps-surface">
      <div className="h-[65px] border-b border-ps-line" />
      <div className="space-y-2 px-5 py-5">
        <div className="h-6 w-2/3 bg-ps-track" />
        <div className="h-4 w-1/2 bg-ps-track" />
      </div>
      <div className="mt-2 grid flex-1 grid-cols-2 border-t border-ps-line" />
    </div>
  )
}
