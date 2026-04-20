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

  if (metrics.affordabilityIndex < 70) {
    insights.push({
      label: 'Higher affordability pressure',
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
