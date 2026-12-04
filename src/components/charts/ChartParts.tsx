/**
 * File: src/components/charts/ChartParts.tsx
 * Author: Asifur Rahman
 * Purpose: Small shared chart pieces: panel header, legend key and range switch.
 */

import type { ReactNode } from 'react'

/** A legend entry drawn like the design: a short coloured bar and a label. */
export function LegendKey({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-2 text-[13px]">
      <span
        aria-hidden="true"
        className="inline-block h-[3px] w-[18px]"
        style={
          dashed
            ? { backgroundImage: `linear-gradient(90deg, ${color} 60%, transparent 60%)`, backgroundSize: '6px 3px' }
            : { background: color }
        }
      />
      {label}
    </span>
  )
}

/** Panel header for a chart: eyebrow + title on the left, controls on the right. */
export function ChartHeader({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ps-ink px-5 py-3">
      <div className="flex flex-col gap-0.5">
        <span className="ps-mono text-xs uppercase tracking-[0.12em] text-ps-muted">{eyebrow}</span>
        <span className="text-[18px] font-semibold">{title}</span>
      </div>
      {children ? <div className="flex flex-wrap items-center gap-4">{children}</div> : null}
    </div>
  )
}

/** Mono segmented range switch (1Y | 5Y | 10Y | All). */
export function RangeSwitch<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label="Time range" className="flex border border-ps-ink">
      {options.map((option, index) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className={`ps-focus ps-mono h-9 min-w-11 px-3 text-[13px] ${index > 0 ? 'border-l border-ps-line' : ''} ${
            option === value ? 'bg-ps-ink text-white' : 'bg-ps-surface text-ps-ink-2 hover:text-ps-ink'
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
