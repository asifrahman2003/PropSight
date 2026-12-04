import { motion } from 'framer-motion'
import { ArrowUpRight, Bookmark, BookmarkCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { MarketData } from '../../types/market'
import { currency, percent } from '../../utils/formatters'

type MarketCardProps = {
  market: MarketData
  saved?: boolean
  onToggleSaved?: (marketId: string) => void
}

export const MarketCard = ({
  market,
  saved = false,
  onToggleSaved,
}: MarketCardProps) => {
  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="group relative overflow-hidden rounded-[8px] border border-white/10 bg-black p-4 transition hover:border-white/25 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="mb-4 flex gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#ff5f57]" />
            <span className="h-2 w-2 rounded-full bg-[#ffbd2e]" />
            <span className="h-2 w-2 rounded-full bg-[#28c840]" />
          </div>
          <h3 className="font-heading text-xl font-semibold text-white">
            {market.city}, {market.state}
          </h3>
          <p className="mt-1 text-sm text-zinc-500">{market.metro}</p>
        </div>
        <button
          type="button"
          onClick={() => onToggleSaved?.(market.id)}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border border-white/12 bg-white/5 text-zinc-400 transition hover:border-white/25 hover:text-white"
          aria-label={saved ? 'Remove from saved markets' : 'Save market'}
        >
          {saved ? (
            <BookmarkCheck className="h-4 w-4" />
          ) : (
            <Bookmark className="h-4 w-4" />
          )}
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 border-t border-l border-white/10 text-sm">
        <div className="min-w-0 border-r border-b border-white/10 p-2.5 sm:p-3">
          <p className="text-xs uppercase text-zinc-500">Home Value</p>
          <p className="mt-1 truncate font-semibold text-white">
            {currency(market.metrics.typicalHomeValue)}
          </p>
        </div>
        <div className="min-w-0 border-r border-b border-white/10 p-2.5 sm:p-3">
          <p className="text-xs uppercase text-zinc-500">Typical Rent</p>
          <p className="mt-1 truncate font-semibold text-white">
            {currency(market.metrics.typicalRent)}
          </p>
        </div>
        <div className="min-w-0 border-r border-b border-white/10 p-2.5 sm:p-3">
          <p className="text-xs uppercase text-zinc-500">Home Growth</p>
          <p className="mt-1 font-semibold text-emerald-300">
            {percent(market.metrics.homeGrowthYoY)}
          </p>
        </div>
        <div className="min-w-0 border-r border-b border-white/10 p-2.5 sm:p-3">
          <p className="text-xs uppercase text-zinc-500">Rent/Price</p>
          <p className="mt-1 font-semibold text-amber-300">
            {percent(market.metrics.rentToPriceRatio)}
          </p>
        </div>
      </div>

      <Link
        to={`/market/${market.id}`}
        className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-zinc-300 transition group-hover:text-white"
      >
        View market dashboard
        <ArrowUpRight className="h-4 w-4" />
      </Link>
    </motion.article>
  )
}
