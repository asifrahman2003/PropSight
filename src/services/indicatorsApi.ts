/**
 * File: src/services/indicatorsApi.ts
 * Author: Asifur Rahman
 * Purpose: API call for the latest mortgage rate.
 */

import { apiRequest, hasApiBaseUrl } from './apiClient'

export type EconomicIndicator = {
  value: number
  observedAt: string
  seriesId: string
  source: string
}

export type IndicatorsResponse = {
  indicators: {
    mortgageRate30?: EconomicIndicator
  }
}

export const indicatorsApi = {
  // Offline mode has no live data, so the calculator keeps its static default.
  getIndicators: (): Promise<IndicatorsResponse> =>
    hasApiBaseUrl
      ? apiRequest<IndicatorsResponse>('/indicators')
      : Promise.resolve({ indicators: {} }),
}
