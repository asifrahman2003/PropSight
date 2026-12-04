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

export type PipelineRunSource = {
  source: string
  metric: string
  observations: number
  regions: number
  latestMonth: string | null
  errors: string[]
  warnings: string[]
}

export type PipelineRun = {
  id: number
  startedAt: string
  finishedAt: string | null
  status: 'running' | 'succeeded' | 'failed'
  summary: {
    sources?: PipelineRunSource[]
    marketsPromoted?: number
    error?: string
  }
}

export type DataSourceStatus = {
  catalog: {
    markets: number
    sourceObservations: number
  }
  sources: SourceSummary[]
  lastRun: PipelineRun | null
  lastSuccessfulRun: PipelineRun | null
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
        lastRun: null,
        lastSuccessfulRun: null,
      })
    }

    return apiRequest<DataSourceStatus>('/data-sources')
  },
}
