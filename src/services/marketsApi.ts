import { mockMarkets } from '../data/mockMarkets'
import type { Insight, MarketData } from '../types/market'
import { getMarketInsights } from '../utils/insights'
import { apiRequest, hasApiBaseUrl } from './apiClient'

export type MarketsResponse = {
  markets: MarketData[]
}

export type MarketResponse = {
  market: MarketData
}

export type CompareMarketsRequest = {
  marketIds: string[]
}

export type CompareMarketsResponse = {
  markets: MarketData[]
}

export type MarketInsightsResponse = {
  marketId: string
  insights: Insight[]
}

const fallbackMarketById = (marketId: string) =>
  mockMarkets.find((market) => market.id === marketId)

const withMockFallback = async <ResponseBody>(
  request: () => Promise<ResponseBody>,
  fallback: () => ResponseBody,
) => {
  if (!hasApiBaseUrl) {
    return fallback()
  }

  return request()
}

export const marketsApi = {
  listMarkets: (query = '') =>
    withMockFallback(
      () =>
        apiRequest<MarketsResponse>(
          `/markets${query ? `?q=${encodeURIComponent(query)}` : ''}`,
        ),
      () => ({
        markets: searchFallback(query),
      }),
    ),

  getMarket: (marketId: string) =>
    withMockFallback(
      () => apiRequest<MarketResponse>(`/market/${encodeURIComponent(marketId)}`),
      () => {
        const market = fallbackMarketById(marketId)

        if (!market) {
          throw new Error(`Market not found: ${marketId}`)
        }

        return { market }
      },
    ),

  compareMarkets: ({ marketIds }: CompareMarketsRequest) =>
    withMockFallback(
      () =>
        apiRequest<CompareMarketsResponse>('/compare', {
          method: 'POST',
          body: JSON.stringify({ marketIds }),
        }),
      () => ({
        markets: mockMarkets.filter((market) => marketIds.includes(market.id)),
      }),
    ),

  getInsights: (marketId: string) =>
    withMockFallback(
      () =>
        apiRequest<MarketInsightsResponse>(
          `/insights?marketId=${encodeURIComponent(marketId)}`,
        ),
      () => {
        const market = fallbackMarketById(marketId)

        if (!market) {
          throw new Error(`Market not found: ${marketId}`)
        }

        return {
          marketId,
          insights: getMarketInsights(market.metrics),
        }
      },
    ),
}

const normalize = (value: string) => value.trim().toLowerCase()

const searchFallback = (query: string) => {
  const normalizedQuery = normalize(query)

  if (!normalizedQuery) {
    return mockMarkets
  }

  return mockMarkets.filter((market) => {
    const searchable = [
      market.city,
      market.state,
      market.metro,
      market.county,
      `${market.city} ${market.state}`,
      ...market.zipSamples,
    ]

    return searchable.some((value) => normalize(value).includes(normalizedQuery))
  })
}
