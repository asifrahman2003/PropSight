import type { MarketData } from '../types/market'
import { percent } from './formatters'

export type MapMetricLayer =
  | 'rentToPriceRatio'
  | 'rentGrowthYoY'
  | 'vacancyRate'
  | 'affordabilityIndex'

export type MapMetricConfig = {
  key: MapMetricLayer
  label: string
  shortLabel: string
  description: string
  getValue: (market: MarketData) => number
  isAvailable: (market: MarketData) => boolean
  formatValue: (value: number) => string
  getTone: (value: number) => 'positive' | 'neutral' | 'caution'
}

export const mapMetricLayers: Record<MapMetricLayer, MapMetricConfig> = {
  rentToPriceRatio: {
    key: 'rentToPriceRatio',
    label: 'Rent-to-price',
    shortLabel: 'Yield',
    description: 'Highlights markets where rent is stronger relative to value.',
    getValue: (market) => market.metrics.rentToPriceRatio,
    isAvailable: () => true,
    formatValue: (value) => percent(value, 0),
    getTone: (value) =>
      value >= 6.2 ? 'positive' : value < 5.9 ? 'caution' : 'neutral',
  },
  rentGrowthYoY: {
    key: 'rentGrowthYoY',
    label: 'Rent growth',
    shortLabel: 'Rent',
    description: 'Shows where rental income is growing fastest year over year.',
    getValue: (market) => market.metrics.rentGrowthYoY,
    isAvailable: () => true,
    formatValue: (value) => percent(value, 1),
    getTone: (value) =>
      value >= 4 ? 'positive' : value < 3 ? 'caution' : 'neutral',
  },
  vacancyRate: {
    key: 'vacancyRate',
    label: 'Vacancy',
    shortLabel: 'Vac',
    description: 'Surfaces markets with tighter or looser rental supply.',
    getValue: (market) => market.metrics.vacancyRate,
    isAvailable: (market) => market.dataCoverage?.vacancyRate !== false,
    formatValue: (value) => percent(value, 1),
    getTone: (value) =>
      value <= 5.5 ? 'positive' : value >= 6 ? 'caution' : 'neutral',
  },
  affordabilityIndex: {
    key: 'affordabilityIndex',
    label: 'Affordability',
    shortLabel: 'Aff',
    description: 'Tracks pressure where lower scores imply weaker affordability.',
    getValue: (market) => market.metrics.affordabilityIndex,
    isAvailable: (market) => market.dataCoverage?.affordabilityIndex !== false,
    formatValue: (value) => value.toFixed(0),
    getTone: (value) =>
      value >= 72 ? 'positive' : value < 69 ? 'caution' : 'neutral',
  },
}

export const mapMetricLayerOptions = Object.values(mapMetricLayers)
