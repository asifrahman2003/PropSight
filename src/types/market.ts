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
  dataCoverage?: {
    vacancyRate: boolean
    rentBurden: boolean
  }
  provenance?: Partial<Record<ProvenanceMetric, MetricProvenance>>
  search?: MarketSearchMatch
}

export type ProvenanceMetric = keyof MarketMetrics | 'population'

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
}

export type InsightTone = 'positive' | 'caution' | 'neutral'

export type Insight = {
  label: string
  tone: InsightTone
}
