/**
 * File: src/utils/formatters.ts
 * Author: Asifur Rahman
 * Purpose: Older number formatting helpers still used by a few components.
 */

export const currency = (value: number, maximumFractionDigits = 0) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits,
  }).format(value)

export const percent = (value: number, maximumFractionDigits = 1) =>
  `${value.toFixed(maximumFractionDigits)}%`

export const compactNumber = (value: number) =>
  new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
