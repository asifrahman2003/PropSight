/**
 * File: src/lib/format.ts
 * Author: Asifur Rahman
 * Purpose: Number, money, change and date formatting, and the break-even rent formula.
 */

// Formatting helpers for the redesigned components.

export const fmtUSD = (n: number, opts: { signed?: boolean } = {}) => {
  const abs = Math.round(Math.abs(n)).toLocaleString('en-US')
  if (n < 0) return `−$${abs}` // true minus sign
  return opts.signed && n > 0 ? `+$${abs}` : `$${abs}`
}

export const fmtPct = (n: number, digits = 1) => {
  const v = Math.abs(n).toFixed(digits)
  return n < 0 ? `−${v}%` : `${v}%`
}

/** Arrow + percentage for a change, e.g. "▲ 3.9%" / "▼ 0.8%". */
export const fmtChange = (n: number, digits = 1) =>
  `${n >= 0 ? '▲' : '▼'} ${Math.abs(n).toFixed(digits)}%`

export const changeColor = (n: number) =>
  n >= 0 ? 'text-ps-pos' : 'text-ps-neg'

/**
 * "2026-12" or "2026-12-03" -> "Dec 2026". Parsed as a local date: a bare
 * "2026-12" given to new Date() is read as UTC and shows as November in U.S.
 * time zones.
 */
export const fmtMonth = (value: string) => {
  const [year, month] = value.split('-').map(Number)
  return new Date(year, (month || 1) - 1, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  })
}

/** "2026-12-03" -> "Dec 3, 2026", read as a local date. */
export const fmtDay = (value: string) => {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Date(year, (month || 1) - 1, day || 1).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/**
 * Monthly rent at which cash flow reaches $0, matching src/utils/investment.ts:
 *   NOI = rent × (1 − vacancy − maintenance) − tax/12 − insurance/12
 *   cash flow = NOI − mortgage
 */
export function breakEvenRent(p: {
  mortgageMonthly: number
  vacancyPct: number
  maintenancePct: number
  taxAnnual: number
  insuranceAnnual: number
}) {
  const share = 1 - p.vacancyPct / 100 - p.maintenancePct / 100
  if (share <= 0) return Infinity
  return (p.mortgageMonthly + p.taxAnnual / 12 + p.insuranceAnnual / 12) / share
}
