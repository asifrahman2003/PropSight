/**
 * File: src/utils/insights.ts
 * Author: Asifur Rahman
 * Purpose: Plain-language signal badges for a market's figures.
 */

import type { Insight, MarketMetrics } from '../types/market'

export const getMarketInsights = (metrics: MarketMetrics): Insight[] => {
  const insights: Insight[] = []

  if (metrics.rentToPriceRatio >= 6.1) {
    insights.push({
      label: 'Strong rent-to-price ratio',
      tone: 'positive',
    })
  }

  if (metrics.homeGrowthYoY - metrics.rentGrowthYoY >= 2) {
    insights.push({
      label: 'Fast home appreciation, weaker cash flow',
      tone: 'caution',
    })
  }

  // 30% is the federal rent-burden line; 33%+ marks cities clearly above it.
  if (metrics.rentBurden >= 33) {
    insights.push({
      label: 'High renter cost burden',
      tone: 'caution',
    })
  }

  if (metrics.vacancyRate <= 5.5) {
    insights.push({
      label: 'Lower vacancy pressure',
      tone: 'positive',
    })
  }

  if (insights.length === 0) {
    insights.push({
      label: 'Moderate rental potential',
      tone: 'neutral',
    })
  }

  return insights
}
