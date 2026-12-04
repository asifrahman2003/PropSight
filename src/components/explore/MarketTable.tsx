/**
 * File: src/components/explore/MarketTable.tsx
 * Author: Asifur Rahman
 * Purpose: Explore page table of markets with compare checkboxes.
 */

import { Link } from 'react-router-dom'
import { changeColor, fmtChange, fmtPct, fmtUSD } from '../../lib/format'
import type { MarketSummary } from '../../types/market'
import { MAX_COMPARE } from '../../lib/compare'
import { Gauge } from '../ui/primitives'

type Props = {
  markets: MarketSummary[]
  total: number
  selectedIds: string[]
  onToggleSelect: (id: string) => void
  onLoadMore?: () => void
}

export function MarketTable({ markets, total, selectedIds, onToggleSelect, onLoadMore }: Props) {
  // Once the compare tray is full, unchecked boxes are disabled; checked ones
  // stay enabled so the user can still remove a market.
  const full = selectedIds.length >= MAX_COMPARE

  return (
    <div className="border border-ps-ink bg-ps-surface">
      {/* Fixed minimum width with horizontal scroll, so columns never squash on phones. */}
      <div className="thin-scrollbar relative overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-[15px]">
          <thead>
            <tr className="ps-mono bg-ps-ink text-left text-[11px] uppercase tracking-[0.1em] text-ps-dark-text">
              <th scope="col" className="w-14 py-3.5 pl-5 font-medium">Cmp</th>
              <th scope="col" className="px-4 py-3.5 font-medium">Market</th>
              <th scope="col" className="px-4 py-3.5 text-right font-medium">Home value</th>
              <th scope="col" className="px-4 py-3.5 text-right font-medium">Typical rent</th>
              <th scope="col" className="px-4 py-3.5 text-right font-medium">Home growth</th>
              <th scope="col" className="w-[220px] px-4 py-3.5 font-medium">Rent-to-price</th>
              <th scope="col" className="w-px py-3.5 pl-4 pr-5">
                <span className="ps-sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {markets.map((market) => {
              const name = `${market.city}, ${market.state}`
              const selected = selectedIds.includes(market.id)
              const { metrics } = market

              return (
                <tr key={market.id} className={`border-b border-ps-line ${selected ? 'bg-ps-field' : ''}`}>
                  <td className="pl-5">
                    <input
                      type="checkbox"
                      checked={selected}
                      disabled={!selected && full}
                      onChange={() => onToggleSelect(market.id)}
                      aria-label={`Compare ${name}`}
                      title={!selected && full ? `Up to ${MAX_COMPARE} markets` : undefined}
                      className="ps-focus h-5 w-5 accent-ps-ink"
                    />
                  </td>
                  <td className="px-4 py-[18px]">
                    <Link to={`/market/${market.id}`} className="ps-focus text-base font-semibold hover:underline">
                      {name}
                    </Link>
                    <div className="mt-0.5 text-[13px] text-ps-muted">{market.metro}</div>
                  </td>
                  <td className="ps-mono px-4 py-[18px] text-right">{fmtUSD(metrics.typicalHomeValue)}</td>
                  <td className="ps-mono px-4 py-[18px] text-right">{fmtUSD(metrics.typicalRent)}</td>
                  <td className={`ps-mono px-4 py-[18px] text-right ${changeColor(metrics.homeGrowthYoY)}`}>
                    {fmtChange(metrics.homeGrowthYoY)}
                  </td>
                  {/* Metrics arrive already in percent (7.2 means 7.2%). The gauge fills against a 10% ceiling. */}
                  <td className="px-4 py-[18px]">
                    <div className="flex items-center gap-3">
                      <span className="ps-mono w-11">{fmtPct(metrics.rentToPriceRatio)}</span>
                      <Gauge value={metrics.rentToPriceRatio} label={`${name} rent-to-price`} />
                    </div>
                  </td>
                  <td className="w-px whitespace-nowrap pl-4 pr-5 text-right">
                    <Link to={`/market/${market.id}`} className="ps-focus inline-flex h-11 items-center text-sm font-medium hover:underline">
                      Dashboard <span className="ps-arrow" aria-hidden="true">→</span>
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="ps-mono flex items-center justify-between px-5 py-3.5 text-xs text-ps-muted">
        <span>
          Showing {markets.length} of {total}
        </span>
        {/* The parent pages through results; the button hides once everything is loaded. */}
        {onLoadMore && markets.length < total ? (
          <button
            type="button"
            onClick={onLoadMore}
            className="ps-focus ps-sans h-10 border border-ps-ink px-4 text-sm font-medium text-ps-ink ps-sweep"
          >
            Load more markets
          </button>
        ) : null}
      </div>
    </div>
  )
}
