import clsx from 'clsx'
import type { Insight } from '../../types/market'

const toneClasses = {
  positive: 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300',
  caution: 'border-amber-400/35 bg-amber-400/10 text-amber-300',
  neutral: 'border-white/15 bg-white/5 text-zinc-300',
}

type InsightBadgeProps = {
  insight: Insight
}

export const InsightBadge = ({ insight }: InsightBadgeProps) => {
  return (
    <span
      className={clsx(
        'inline-flex rounded-[6px] border px-2.5 py-1 text-xs font-medium',
        toneClasses[insight.tone],
      )}
    >
      {insight.label}
    </span>
  )
}
