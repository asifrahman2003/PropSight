/**
 * File: src/types/deals.ts
 * Author: Asifur Rahman
 * Purpose: TypeScript types for Deal Finder requests and results.
 */

export type DealSort = 'cashOnCash' | 'cashFlow' | 'capRate'

export type DealSearch = {
  maxPrice?: number
  downPaymentPercent?: number
  /** Leave empty to use the latest Freddie Mac 30-year average. */
  mortgageRate?: number
  minCashOnCash?: number
  state?: string
  sort?: DealSort
  limit?: number
}

export type DealHighlight = {
  tone: 'positive' | 'caution'
  text: string
}

export type Deal = {
  marketId: string
  city: string
  state: string
  inputs: {
    purchasePrice: number
    rentMonthly: number
    downPaymentPercent: number
    mortgageRatePercent: number
    propertyTaxAnnual: number
    insuranceAnnual: number
    maintenancePercent: number
    vacancyPercent: number
    propertyTaxRate: number
  }
  /** Inputs that fell back to a national default because the city lacks data. */
  estimatedInputs: Array<'vacancyPercent' | 'propertyTaxRate'>
  results: {
    monthlyCashFlow: number
    capRate: number
    grossRentMultiplier: number
    cashOnCashReturn: number
    monthlyMortgagePayment: number
    monthlyNOI: number
    downPayment: number
  }
  context: {
    rentToPriceMonthlyPercent: number
    rentGrowthYoY: number
    homeGrowthYoY: number
    rentBurden: number | null
    daysToPending: number | null
    population: number
  }
  highlights: DealHighlight[]
}

export type DealsResponse = {
  assumptions: {
    down_payment_percent: number
    mortgage_rate_percent: number
    insurance_percent: number
    maintenance_percent: number
    mortgageRateSource: string
  }
  marketsConsidered: number
  matches: number
  cashFlowPositive: number
  deals: Deal[]
}
