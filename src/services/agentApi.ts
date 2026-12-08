/**
 * File: src/services/agentApi.ts
 * Author: Asifur Rahman
 * Purpose: API calls for the AI analyst: status, eval results and the streamed chat.
 */

import { ApiError, apiRequest, apiUrl, getStoredAuthToken, hasApiBaseUrl } from './apiClient'

export type AgentStatus = {
  available: boolean
  model: string
  signedIn: boolean
  /** Asking without an account, with a smaller daily allowance. */
  guest: boolean
  dailyLimit: number
  /** What an account gets, for "sign in for more". */
  signedInDailyLimit: number
  usedToday: number | null
}

export type ChatLookup = { name: string; input: Record<string, unknown>; result?: string }

/** A turn sent back to the server; assistant turns list the lookups they made. */
export type ChatTurn = { role: 'user' | 'assistant'; content: string; lookups?: ChatLookup[] }

/**
 * A chart the analyst drew (backend chart_history tool). The values come
 * straight from the database; the model only chose the measure, places and years.
 */
export type AnalystChart = {
  title: string
  metric: 'homeValue' | 'rent' | 'rentToPrice' | 'mortgageRate'
  unit: 'usd' | 'percent'
  source: string
  /** One line per market (key = market id), or one for the mortgage rate. */
  series: { key: string; name: string }[]
  /** One row per month ("2024-06"), with each line's value or null. */
  points: Array<{ month: string } & Record<string, number | string | null>>
}

/** Events streamed by POST /agent/chat (see backend/analyst.py). */
export type AgentEvent =
  | { type: 'text'; text: string }
  | { type: 'tool'; id: string; name: string; label: string; input: Record<string, unknown> }
  | { type: 'tool_done'; id: string; ok: boolean; result?: string }
  | { type: 'chart'; id: string; chart: AnalystChart }
  | { type: 'error'; message: string }
  | {
      type: 'done'
      stopReason: string
      usage: { input: number; output: number; cache_write: number; cache_read: number }
      costUsd: number
    }

/** GET /agent/evals: the latest graded run of the analyst (backend/evals.py). */
export type AgentEvals = {
  ranAt: string
  model: string
  cases: number
  passed: number
  passRate: number
  costUsd: number
  byCategory: Record<string, string>
  results: { id: string; category: string; question: string; passed: boolean; checks: string[]; lookups: number }[]
}

export const agentApi = {
  getEvals: (): Promise<AgentEvals> => apiRequest<AgentEvals>('/agent/evals'),

  getStatus: (): Promise<AgentStatus> =>
    hasApiBaseUrl
      ? apiRequest<AgentStatus>('/agent/status')
      : Promise.resolve({
          available: false,
          model: '',
          signedIn: false,
          guest: false,
          dailyLimit: 0,
          signedInDailyLimit: 0,
          usedToday: null,
        }),

  /** Ask a question; ``onEvent`` receives each streamed event in order. */
  chat: async (
    messages: ChatTurn[],
    onEvent: (event: AgentEvent) => void,
    signal?: AbortSignal,
  ): Promise<void> => {
    const token = getStoredAuthToken()
    const response = await fetch(apiUrl('/agent/chat'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ messages }),
      signal,
    })

    if (!response.ok || !response.body) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null
      throw new ApiError(response.status, payload?.error ?? 'The AI analyst is unavailable.')
    }

    // Server-sent events: "data: {json}" records separated by a blank line.
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    for (;;) {
      const { done, value } = await reader.read()

      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const records = buffer.split('\n\n')
      buffer = records.pop() ?? ''

      for (const record of records) {
        const data = record
          .split('\n')
          .filter((line) => line.startsWith('data: '))
          .map((line) => line.slice('data: '.length))
          .join('\n')

        if (data) onEvent(JSON.parse(data) as AgentEvent)
      }
    }
  },
}
