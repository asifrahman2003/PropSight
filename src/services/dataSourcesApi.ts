import { mockMarkets } from '../data/mockMarkets'
import { apiRequest, hasApiBaseUrl } from './apiClient'

export type SourceSummary = {
  source: string
  metric: string
  observations: number
  regions: number
  firstDate: string
  lastDate: string
  lastLoadedAt: string
}

export type DataSourceStatus = {
  catalog: {
    markets: number
    sourceObservations: number
  }
  sources: SourceSummary[]
}

export const dataSourcesApi = {
  getStatus: (): Promise<DataSourceStatus> => {
    if (!hasApiBaseUrl) {
      return Promise.resolve({
        catalog: {
          markets: mockMarkets.length,
          sourceObservations: 0,
        },
        sources: [],
      })
    }

    return apiRequest<DataSourceStatus>('/data-sources')
  },
}
