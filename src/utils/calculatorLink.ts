/**
 * File: src/utils/calculatorLink.ts
 * Author: Asifur Rahman
 * Purpose: Builds calculator links pre-filled from a market or deal.
 */

import type { InvestmentInputs } from './investment'

// Query parameter for each calculator input. The calculator reads these to
// start from a deal or market instead of its static defaults.
export const CALCULATOR_PARAMS = {
  purchasePrice: 'price',
  downPaymentPercent: 'down',
  mortgageRatePercent: 'rate',
  propertyTaxAnnual: 'tax',
  insuranceAnnual: 'insurance',
  expectedRentMonthly: 'rent',
  maintenancePercent: 'maintenance',
  vacancyPercent: 'vacancy',
} as const satisfies Record<keyof InvestmentInputs, string>

/** Link to the calculator prefilled with ``inputs``; ``label`` names the source. */
export const calculatorLink = (
  inputs: Partial<InvestmentInputs>,
  label?: string,
) => {
  const params = new URLSearchParams()

  for (const [key, param] of Object.entries(CALCULATOR_PARAMS)) {
    const value = inputs[key as keyof InvestmentInputs]

    if (typeof value === 'number' && Number.isFinite(value)) {
      params.set(param, String(Math.round(value * 100) / 100))
    }
  }

  if (label) params.set('from', label)

  return `/calculator?${params.toString()}`
}
