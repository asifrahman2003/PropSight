/**
 * File: src/utils/mapLayers.ts
 * Author: Asifur Rahman
 * Purpose: Map layer definitions: metric, colour bands and labels.
 */

import type { MarketSummary } from '../types/market'
import { percent } from './formatters'

export type MapMetricLayer = 'rentToPriceRatio' | 'rentGrowthYoY' | 'vacancyRate' | 'rentBurden'

/** Low / mid / high, shown as grey / ink / orange markers. */
export type MapBand = 0 | 1 | 2

export type MapMetricConfig = {
  key: MapMetricLayer
  label: string
  description: string
  getValue: (market: MarketSummary) => number
  isAvailable: (market: MarketSummary) => boolean
  formatValue: (value: number) => string
  /** Two cut points; values below the first are low, at or above the second high. */
  cuts: [number, number]
  bandLabels: [string, string, string]
}

export const mapMetricLayers: Record<MapMetricLayer, MapMetricConfig> = {
  rentToPriceRatio: {
    key: 'rentToPriceRatio',
    label: 'Rent-to-price',
    description: 'Annual rent ÷ home value. Higher means rent is stronger relative to price.',
    getValue: (market) => market.metrics.rentToPriceRatio,
    isAvailable: () => true,
    formatValue: (value) => percent(value, 1),
    cuts: [5, 7],
    bandLabels: ['Under 5%', '5–7%', '7%+'],
  },
  rentGrowthYoY: {
    key: 'rentGrowthYoY',
    label: 'Rent growth',
    description: 'Change in typical rent over the past year.',
    getValue: (market) => market.metrics.rentGrowthYoY,
    isAvailable: () => true,
    formatValue: (value) => percent(value, 1),
    cuts: [2, 4],
    bandLabels: ['Under 2%', '2–4%', '4%+'],
  },
  vacancyRate: {
    key: 'vacancyRate',
    label: 'Rental vacancy',
    description: 'Share of rental homes empty and for rent. Lower means tighter supply.',
    getValue: (market) => market.metrics.vacancyRate,
    isAvailable: (market) => market.dataCoverage?.vacancyRate !== false,
    formatValue: (value) => percent(value, 1),
    cuts: [4, 6],
    bandLabels: ['Under 4%', '4–6%', '6%+'],
  },
  rentBurden: {
    key: 'rentBurden',
    label: 'Rent-to-income',
    description:
      'Median gross rent (rent plus utilities) as a percentage of renter household income (Census ACS B25071). Above 30% means the median renter household is cost-burdened.',
    getValue: (market) => market.metrics.rentBurden,
    isAvailable: (market) => market.dataCoverage?.rentBurden !== false,
    formatValue: (value) => percent(value, 1),
    cuts: [30, 35],
    bandLabels: ['Under 30%', '30–35%', '35%+'],
  },
}

export const mapMetricLayerOptions = Object.values(mapMetricLayers)

export const bandOf = (layer: MapMetricConfig, value: number): MapBand =>
  value >= layer.cuts[1] ? 2 : value >= layer.cuts[0] ? 1 : 0

export const BAND_COLORS = ['#DAD8D2', '#141414', '#FF5A1F'] as const
