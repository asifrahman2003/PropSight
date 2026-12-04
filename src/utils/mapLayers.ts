import type { MarketData } from '../types/market'
import { percent } from './formatters'

export type MapMetricLayer =
  | 'rentToPriceRatio'
  | 'rentGrowthYoY'
  | 'vacancyRate'
  | 'rentBurden'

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
    label: 'Rental vacancy',
    shortLabel: 'Vac',
    description: 'Surfaces markets with tighter or looser rental supply.',
    getValue: (market) => market.metrics.vacancyRate,
    isAvailable: (market) => market.dataCoverage?.vacancyRate !== false,
    formatValue: (value) => percent(value, 1),
    getTone: (value) =>
      value <= 5.5 ? 'positive' : value >= 8 ? 'caution' : 'neutral',
  },
  rentBurden: {
    key: 'rentBurden',
    label: 'Rent burden',
    shortLabel: 'Burden',
    description:
      'Share of income the typical renter spends on rent; above 30% is considered burdened.',
    getValue: (market) => market.metrics.rentBurden,
    isAvailable: (market) => market.dataCoverage?.rentBurden !== false,
    formatValue: (value) => percent(value, 0),
    getTone: (value) =>
      value < 30 ? 'positive' : value >= 33 ? 'caution' : 'neutral',
  },
}

export const mapMetricLayerOptions = Object.values(mapMetricLayers)
