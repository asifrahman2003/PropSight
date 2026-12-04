/**
 * File: src/services/marketsApi.ts
 * Author: Asifur Rahman
 * Purpose: API calls for markets, comparisons, forecasts, history, overview and saved markets, with offline fallbacks.
 */

import { mockMarkets } from '../data/mockMarkets'
import type {
  BacktestSummary,
  MarketHistory,
  MarketOverview,
  MortgageRateHistory,
  ForecastPoint,
  Insight,
  MarketData,
  MarketSummary,
  MarketForecast,
  MarketsMetadata,
} from '../types/market'
import { getMarketInsights } from '../utils/insights'
import { apiRequest, hasApiBaseUrl } from './apiClient'

export type MarketsResponse = {
  /** Summaries: the detail fields come from getMarket. */
  markets: MarketSummary[]
  metadata: MarketsMetadata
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

export type MarketForecastResponse = MarketForecast

export type SavedMarketsResponse = {
  userId: string
  savedMarketIds: string[]
  markets?: MarketData[]
}

type ListMarketsOptions = {
  limit?: number
}

const fallbackMarketById = (marketId: string) =>
  mockMarkets.find((market) => market.id === marketId)

// Same key WatchlistContext uses, so the offline API and the guest
// watchlist read and write one shared list.
const SAVED_MARKETS_KEY = 'propsight.watchlist'

// Every call below has a real API request and an offline fallback built from
// the bundled mock markets. The fallback is only used when no API base URL is
// configured; a failing API still throws so the UI can show the error.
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
  // GET /markets?q=&limit=: ranked market summaries plus search metadata
  // (match counts, suggestions, available filters).
  listMarkets: (query = '', options: ListMarketsOptions = {}) =>
    withMockFallback(
      () =>
        apiRequest<MarketsResponse>(
          `/markets${createMarketSearchParams(query, options)}`,
        ),
      () => searchFallback(query, options),
    ),

  // GET /market/:id: the full market record, including metrics and trend.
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

  // POST /compare: full records for several markets in one round trip.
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

  // GET /market/:id/history: monthly home value and rent series with the
  // source of each. Months are returned as YYYY-MM strings.
  getMarketHistory: (marketId: string) =>
    withMockFallback(
      () => apiRequest<MarketHistory>(`/market/${encodeURIComponent(marketId)}/history`),
      () => {
        // Offline: only the 12 months bundled with the demo data.
        const market = fallbackMarketById(marketId)
        const toMonth = (label: string) => {
          const date = new Date(`1 ${label}`)
          return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
        }

        return {
          marketId,
          homeValue: (market?.trend ?? []).map((p) => ({ month: toMonth(p.month), value: p.homeValue })),
          rent: (market?.trend ?? []).map((p) => ({ month: toMonth(p.month), value: p.rent })),
          sources: { homeValue: 'Demo data', rent: 'Demo data' },
        }
      },
    ),

  // These three have no offline fallback. Their data is optional context, so
  // callers catch the error and render without it.
  getOverview: () => apiRequest<MarketOverview>('/overview'),

  getMortgageRateHistory: () =>
    apiRequest<MortgageRateHistory>('/indicators/history'),

  getForecastAccuracy: () =>
    apiRequest<BacktestSummary>('/forecast/accuracy'),

  // GET /forecast: a short baseline projection. The offline version mirrors
  // the backend method on the 12 bundled demo months.
  getForecast: (marketId: string, months = 3) =>
    withMockFallback(
      () =>
        apiRequest<MarketForecastResponse>(
          `/forecast?marketId=${encodeURIComponent(marketId)}&months=${months}`,
        ),
      () => {
        const market = fallbackMarketById(marketId)

        if (!market) {
          throw new Error(`Market not found: ${marketId}`)
        }

        return createFallbackForecast(market, months)
      },
    ),

  // Saved-market endpoints need a signed-in user. Each returns the updated id
  // list so the caller can replace its optimistic state with the server's.
  // Offline, they read and write the browser's copy as a fake "local-user".
  getSavedMarkets: () =>
    withMockFallback(
      () => apiRequest<SavedMarketsResponse>('/saved-markets'),
      () => {
        const savedMarketIds = readLocalSavedMarketIds()

        return {
          userId: 'local-user',
          savedMarketIds,
          markets: mockMarkets.filter((market) =>
            savedMarketIds.includes(market.id),
          ),
        }
      },
    ),

  saveMarket: (marketId: string) =>
    withMockFallback(
      () =>
        apiRequest<SavedMarketsResponse>('/saved-markets', {
          method: 'POST',
          body: JSON.stringify({ marketId }),
        }),
      () => {
        const savedMarketIds = Array.from(
          new Set([...readLocalSavedMarketIds(), marketId]),
        )
        writeLocalSavedMarketIds(savedMarketIds)

        return {
          userId: 'local-user',
          savedMarketIds,
        }
      },
    ),

  deleteSavedMarket: (marketId: string) =>
    withMockFallback(
      () =>
        apiRequest<SavedMarketsResponse>(
          `/saved-markets/${encodeURIComponent(marketId)}`,
          {
            method: 'DELETE',
          },
        ),
      () => {
        const savedMarketIds = readLocalSavedMarketIds().filter(
          (savedMarketId) => savedMarketId !== marketId,
        )
        writeLocalSavedMarketIds(savedMarketIds)

        return {
          userId: 'local-user',
          savedMarketIds,
        }
      },
    ),
}

const createMarketSearchParams = (
  query: string,
  { limit }: ListMarketsOptions,
) => {
  const params = new URLSearchParams()

  if (query) {
    params.set('q', query)
  }

  if (limit) {
    params.set('limit', String(limit))
  }

  const queryString = params.toString()

  return queryString ? `?${queryString}` : ''
}

const normalize = (value: string) => value.trim().toLowerCase()

// Offline stand-in for GET /markets. It scores mock markets by which fields
// match and returns metadata in the same shape as the API, so search UI code
// needs no offline branch. An empty query returns everything unranked.
const searchFallback = (
  query: string,
  { limit }: ListMarketsOptions,
): MarketsResponse => {
  const normalizedQuery = normalize(query)

  const markets = normalizedQuery
    ? mockMarkets
        .map((market) => attachSearchMetadata(market, normalizedQuery))
        .filter((market) => (market.search?.score ?? 0) > 0)
        .sort(
          (firstMarket, secondMarket) =>
            (secondMarket.search?.score ?? 0) - (firstMarket.search?.score ?? 0),
        )
    : mockMarkets.map((market) => ({
        ...market,
        search: {
          matchedFields: [],
          primaryMatch: `${market.city}, ${market.state}`,
          score: 0,
        },
      }))

  // totalMatches and hasMore are computed before the limit is applied, so
  // the UI knows how many results were cut off.
  const limitedMarkets = limit ? markets.slice(0, limit) : markets
  const matchedFields = Array.from(
    new Set(markets.flatMap((market) => market.search?.matchedFields ?? [])),
  ).sort()

  return {
    markets: limitedMarkets,
    metadata: {
      query,
      count: limitedMarkets.length,
      totalMatches: markets.length,
      totalMarkets: mockMarkets.length,
      limit: limit ?? null,
      hasMore: Boolean(limit && markets.length > limit),
      matchedFields,
      suggestions: markets.slice(0, 4).map((market) => ({
        marketId: market.id,
        label: `${market.city}, ${market.state}`,
        matchedFields: market.search?.matchedFields ?? [],
        score: market.search?.score ?? 0,
      })),
      availableFilters: {
        regionTypes: ['city'],
        metricLayers: [
          'rentToPriceRatio',
          'rentGrowthYoY',
          'vacancyRate',
          'rentBurden',
        ],
      },
    },
  }
}

const attachSearchMetadata = (
  market: MarketData,
  normalizedQuery: string,
): MarketData => {
  const candidates = {
    city: [market.city],
    state: [market.state],
    metro: [market.metro],
    county: [market.county],
    zipSamples: market.zipSamples,
    cityState: [`${market.city} ${market.state}`],
  }
  // Relevance weights: a city name match matters most, a state match least.
  // The score is the sum over matched fields, plus 25 for an exact match.
  const weights = {
    city: 90,
    state: 20,
    metro: 55,
    county: 45,
    zipSamples: 70,
    cityState: 80,
  }
  const matchedFields = Object.entries(candidates).flatMap(([field, values]) =>
    values.some((value) => normalize(value).includes(normalizedQuery))
      ? [field]
      : [],
  )
  const exactMatchBonus = Object.values(candidates).some((values) =>
    values.some((value) => normalize(value) === normalizedQuery),
  )
    ? 25
    : 0
  const score =
    matchedFields.reduce(
      (total, field) => total + weights[field as keyof typeof weights],
      0,
    ) + exactMatchBonus

  return {
    ...market,
    search: {
      matchedFields,
      primaryMatch: `${market.city}, ${market.state}`,
      score,
    },
  }
}

// Offline forecast: carry each metric forward by its average month-on-month
// change over the last three months. The horizon is clamped to 1-12 months.
const createFallbackForecast = (
  market: MarketData,
  months: number,
): MarketForecastResponse => {
  const projection: ForecastPoint[] = []
  const lastPoint = market.trend.at(-1)

  if (!lastPoint) {
    return {
      marketId: market.id,
      method: 'three-month moving-average delta baseline',
      horizonMonths: months,
      generatedFrom: null,
      projection,
    }
  }

  const horizonMonths = Math.max(1, Math.min(months, 12))
  const deltas = {
    homeValue: averageDelta(market.trend, 'homeValue'),
    // Half-strength for rents, matching the backend (backend/forecasting.py).
    rent: averageDelta(market.trend, 'rent') * 0.5,
    rentBurden: averageDelta(market.trend, 'rentBurden'),
    vacancyRate: averageDelta(market.trend, 'vacancyRate'),
  }
  const running = { ...lastPoint }

  for (let index = 1; index <= horizonMonths; index += 1) {
    running.homeValue += deltas.homeValue
    running.rent += deltas.rent
    running.rentBurden += deltas.rentBurden
    running.vacancyRate += deltas.vacancyRate

    projection.push({
      month: addMonths(lastPoint.month, index),
      homeValue: Math.round(running.homeValue),
      rent: Math.round(running.rent),
      rentBurden: Number(running.rentBurden.toFixed(1)),
      vacancyRate: Number(running.vacancyRate.toFixed(2)),
      forecast: true,
    })
  }

  return {
    marketId: market.id,
    method: 'three-month moving-average delta baseline',
    horizonMonths,
    generatedFrom: {
      startMonth: market.trend.at(-4)?.month ?? market.trend[0].month,
      endMonth: lastPoint.month,
    },
    projection,
  }
}

// Mean of the last (up to) three month-to-month differences for one metric.
const averageDelta = (
  trend: MarketData['trend'],
  key: keyof Omit<MarketData['trend'][number], 'month'>,
) => {
  const startIndex = Math.max(1, trend.length - 3)
  const deltas = trend
    .slice(startIndex)
    .map((point, index) => point[key] - trend[startIndex + index - 1][key])

  return deltas.reduce((total, value) => total + value, 0) / deltas.length
}

// Demo trend months are labels like "Jan 2025"; returns a label in the same
// format so forecast points line up with history on the chart.
const addMonths = (monthLabel: string, monthsToAdd: number) => {
  const [monthName, yearLabel] = monthLabel.split(' ')
  const monthIndex = new Date(`${monthName} 1, ${yearLabel}`).getMonth()
  const date = new Date(Number(yearLabel), monthIndex + monthsToAdd, 1)

  return date.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  })
}

const readLocalSavedMarketIds = () => {
  if (typeof window === 'undefined') {
    return []
  }

  const rawValue = localStorage.getItem(SAVED_MARKETS_KEY)

  if (!rawValue) {
    return []
  }

  try {
    const parsed = JSON.parse(rawValue)

    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === 'string')
      : []
  } catch {
    return []
  }
}

const writeLocalSavedMarketIds = (savedMarketIds: string[]) => {
  if (typeof window === 'undefined') {
    return
  }

  localStorage.setItem(SAVED_MARKETS_KEY, JSON.stringify(savedMarketIds))
}
