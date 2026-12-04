/**
 * File: src/services/dealsApi.ts
 * Author: Asifur Rahman
 * Purpose: API call for the Deal Finder.
 */

import type { DealSearch, DealsResponse } from '../types/deals'
import { ApiError, apiRequest, hasApiBaseUrl } from './apiClient'

export const dealsApi = {
  findDeals: (search: DealSearch): Promise<DealsResponse> => {
    if (!hasApiBaseUrl) {
      return Promise.reject(
        new ApiError(0, 'The Deal Finder needs the PropSight API, which is not configured.'),
      )
    }

    const params = new URLSearchParams()

    for (const [key, value] of Object.entries(search)) {
      if (value !== undefined && value !== '') params.set(key, String(value))
    }

    return apiRequest<DealsResponse>(`/deals?${params.toString()}`)
  },
}
