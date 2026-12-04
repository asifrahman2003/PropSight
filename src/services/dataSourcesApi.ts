/**
 * File: src/services/dataSourcesApi.ts
 * Author: Asifur Rahman
 * Purpose: API call for data pipeline status and coverage.
 */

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
    // In a build with no API configured, report the bundled mock catalogue
    // and no pipeline runs, so the status page still renders.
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

    // GET /data-sources: catalogue counts, per-source coverage and the latest
    // pipeline runs.
    return apiRequest<DataSourceStatus>('/data-sources')
  },
}
