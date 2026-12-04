/**
 * File: src/types/market.ts
 * Author: Asifur Rahman
 * Purpose: TypeScript types for markets, history, forecasts and the site overview.
 */

import type { MarketGeo } from './geo'

export type TrendPoint = {
  month: string
  homeValue: number
  rent: number
  /** Median rent as % of renter household income (Census ACS). */
  rentBurden: number
  vacancyRate: number
}

export type MarketMetrics = {
  typicalHomeValue: number
  typicalRent: number
  homeGrowthYoY: number
  rentGrowthYoY: number
  vacancyRate: number
  /** Median rent as % of renter household income (Census ACS). */
  rentBurden: number
  rentToPriceRatio: number
}

export type MarketData = {
  id: string
  city: string
  state: string
  metro: string
  county: string
  zipSamples: string[]
  population: number
  overview: string
  geo: MarketGeo
  metrics: MarketMetrics
  trend: TrendPoint[]
  /** Metro-level Zillow market-speed metrics; each city shows its metro's. */
  marketSpeed?: MarketSpeed
  /** Effective annual property tax, percent of home value (Census ACS). */
  propertyTaxRate?: number
  forecastAccuracy?: ForecastAccuracy
  /** Plain-language notes about unusual or unreliable data for this market. */
  dataWarnings?: string[]
  /** Yearly Census ACS 1-year figures; years without a survey are absent. */
  yearly?: YearlyStat[]
  dataCoverage?: {
    vacancyRate: boolean
    rentBurden: boolean
    marketSpeed?: boolean
    propertyTax?: boolean
  }
  provenance?: Partial<Record<ProvenanceMetric, MetricProvenance>>
  search?: MarketSearchMatch
}

/** What GET /markets returns per market: everything but the detail-page fields. */
export type MarketSummary = Omit<MarketData, 'trend' | 'provenance' | 'yearly' | 'overview'>

export type MarketSpeed = {
  /** Zillow metro name, e.g. "Phoenix, AZ". */
  metro: string
  daysToPending: number
  /** Percent of listings with a price cut this month. */
  priceCutShare: number
  /** Median sale price as a percent of list price. */
  saleToListRatio: number
}

export type ProvenanceMetric =
  | keyof MarketMetrics
  | 'population'
  | 'daysToPending'
  | 'priceCutShare'
  | 'saleToListRatio'
  | 'propertyTaxRate'

export type MetricProvenance = {
  source: string
  observedAt: string | null
  methodology: string
}

export type MarketSearchMatch = {
  matchedFields: string[]
  primaryMatch: string
  score: number
}

export type MarketSearchSuggestion = {
  marketId: string
  label: string
  matchedFields: string[]
  score: number
}

export type MarketsMetadata = {
  query: string
  count: number
  totalMatches: number
  totalMarkets: number
  limit: number | null
  hasMore: boolean
  matchedFields: string[]
  suggestions: MarketSearchSuggestion[]
  availableFilters: {
    regionTypes: string[]
    metricLayers: string[]
  }
}

export type ForecastPoint = TrendPoint & {
  forecast: true
}

export type MarketForecast = {
  marketId: string
  method: string
  horizonMonths: number
  generatedFrom: {
    startMonth: string
    endMonth: string
  } | null
  projection: ForecastPoint[]
  /** How far off this method has been, measured by replaying history. */
  accuracy?: {
    market: ForecastAccuracy
    /** Average 3-month miss across all markets, percent. */
    overall: { homeValue: number | null; rent: number | null } | null
    backtestPeriod: { start: string; end: string | null } | null
  }
}

export type ForecastAccuracy = {
  /** This market's average 3-month forecast miss, percent. */
  homeValueMape3m: number | null
  rentMape3m: number | null
}

export type BacktestSummaryRow = {
  cases: number
  mape: number | null
  medianApe: number | null
  naiveMape: number | null
  beatsNaiveShare: number | null
}

export type BacktestSummary = {
  createdAt: string
  method: string
  comparedWith: string
  start: string
  outOfSampleStart: string
  end: string | null
  markets: number
  metrics: Record<
    'homeValue' | 'rent',
    Record<'1' | '2' | '3', { all: BacktestSummaryRow; outOfSample: BacktestSummaryRow }>
  >
}

export type InsightTone = 'positive' | 'caution' | 'neutral'

export type Insight = {
  label: string
  tone: InsightTone
}

export type YearlyStat = {
  year: number
  rentalVacancy: number | null
  rentBurden: number | null
}

export type HistoryPoint = { month: string; value: number }

export type MarketHistory = {
  marketId: string
  /** Monthly, "YYYY-MM". Home values from 2000, rents from 2015 (varies by city). */
  homeValue: HistoryPoint[]
  rent: HistoryPoint[]
  sources: { homeValue: string; rent: string }
}

export type MortgageRateHistory = {
  mortgageRate30: HistoryPoint[]
  source: string
}

/** GET /overview: headline figures for the home page. */
export type MarketOverview = {
  markets: number
  observations: number
  medians: { homeValue: number; homeGrowthYoY: number; rent: number; rentGrowthYoY: number; rentToPrice: number }
  cashFlowPositive: number
  dealAssumptions: { downPaymentPercent: number; mortgageRatePercent: number }
  rentToPriceDistribution: { label: string; count: number }[]
  forecastAccuracy: {
    since: string
    metrics: Record<'homeValue' | 'rent', { mape: number | null; naiveMape: number | null }>
  } | null
  dataMonth: string | null
  lastRefresh: string | null
}
