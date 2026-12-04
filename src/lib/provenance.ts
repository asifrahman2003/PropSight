/**
 * File: src/lib/provenance.ts
 * Author: Asifur Rahman
 * Purpose: Formats a figure's source and date for display.
 */

import type { MetricProvenance } from '../types/market'

/** When a figure is from: a month for Zillow and FRED, a year or year range for the Census. */
export const sourceDate = ({ source, observedAt }: MetricProvenance) => {
  if (!observedAt) return null
  const year = Number(observedAt.slice(0, 4))
  // ACS 1-year values describe one year; 5-year values a five-year window.
  if (source.includes('ACS 1-year')) return `${year}`
  if (source.includes('ACS')) return `${year - 4}–${year}`
  if (source.includes('Population')) return `July ${year}`
  const [, month] = observedAt.split('-').map(Number)
  return new Date(year, (month || 1) - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

/** "Zillow Research ZHVI · Oct 2026" */
export const sourceLine = (provenance?: MetricProvenance) => {
  if (!provenance) return null
  const date = sourceDate(provenance)
  return date ? `${provenance.source} · ${date}` : provenance.source
}
