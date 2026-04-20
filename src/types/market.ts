import type { MarketGeo } from './geo'

export type TrendPoint = {
  month: string
  homeValue: number
  rent: number
  affordability: number
  vacancyRate: number
}

export type MarketMetrics = {
  typicalHomeValue: number
  typicalRent: number
  homeGrowthYoY: number
  rentGrowthYoY: number
  vacancyRate: number
  affordabilityIndex: number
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
}

export type InsightTone = 'positive' | 'caution' | 'neutral'

export type Insight = {
  label: string
  tone: InsightTone
}
