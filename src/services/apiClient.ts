/**
 * File: src/services/apiClient.ts
 * Author: Asifur Rahman
 * Purpose: HTTP client for the API: base URL, auth header and error handling.
 */

import { trackServerRequest } from './serverStatus'

const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '')
const API_BASE_URL = configuredApiBaseUrl || (import.meta.env.DEV ? '/api' : '')
const AUTH_TOKEN_KEY = 'propsight.auth-token'
// Visitors see the production message; the free API server sleeps when idle
// and takes about a minute to wake.
const API_UNAVAILABLE_MESSAGE = import.meta.env.DEV
  ? 'The PropSight API is unavailable. Start it with `npm run dev:all` and retry.'
  : "PropSight's server is starting up or unavailable. Please try again in a minute."
const GATEWAY_ERROR_STATUSES = new Set([502, 503, 504])

export const hasApiBaseUrl = Boolean(API_BASE_URL)

/**
 * Start waking the API as soon as the site opens, so pages that load data
 * later (or not at all) don't each wait on a sleeping server.
 */
export const wakeApiServer = () => {
  if (!API_BASE_URL) return

  void trackServerRequest(fetch(`${API_BASE_URL}/health`), (result) => result.ok).catch(
    () => undefined,
  )
}

/** Full URL for an API path, for requests that apiRequest() can't make (streams). */
export const apiUrl = (path: string) => `${API_BASE_URL}${path}`

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export const getStoredAuthToken = () => {
  if (typeof window === 'undefined') return null

  return window.localStorage.getItem(AUTH_TOKEN_KEY)
}

export const storeAuthToken = (token: string) => {
  window.localStorage.setItem(AUTH_TOKEN_KEY, token)
}

export const clearStoredAuthToken = () => {
  window.localStorage.removeItem(AUTH_TOKEN_KEY)
}

export const apiRequest = async <ResponseBody>(
  path: string,
  init?: RequestInit,
) => {
  if (!API_BASE_URL) {
    throw new ApiError(0, 'VITE_API_BASE_URL is not configured')
  }

  const headers = new Headers(init?.headers)
  const authToken = getStoredAuthToken()

  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  if (authToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${authToken}`)
  }

  let response: Response

  try {
    response = await trackServerRequest(
      fetch(`${API_BASE_URL}${path}`, { ...init, headers }),
      // While the host is starting, its proxy may answer 502/503/504 itself.
      (result) => !GATEWAY_ERROR_STATUSES.has(result.status),
    )
  } catch {
    throw new ApiError(0, API_UNAVAILABLE_MESSAGE)
  }

  if (!response.ok) {
    const errorPayload = await response
      .json()
      .catch(() => null) as { error?: string } | null

    // The Vite dev proxy answers with a plain-text 502/503/504 when Flask is
    // not running, so treat a gateway error without a JSON body as "API down".
    if (!errorPayload && GATEWAY_ERROR_STATUSES.has(response.status)) {
      throw new ApiError(response.status, API_UNAVAILABLE_MESSAGE)
    }

    throw new ApiError(
      response.status,
      errorPayload?.error || `Request failed: ${path}`,
    )
  }

  return response.json() as Promise<ResponseBody>
}
