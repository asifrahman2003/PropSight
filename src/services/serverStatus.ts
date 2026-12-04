/**
 * File: src/services/serverStatus.ts
 * Author: Asifur Rahman
 * Purpose: Tracks whether the API has answered yet, for the server wake-up notice.
 */

/**
 * Whether the API server has answered yet on this page load.
 *
 * The production API runs on a free host that sleeps after 15 idle minutes;
 * the first request then waits 30-60 seconds while it starts. If a request
 * is still pending after WAKING_NOTICE_DELAY_MS and the server has not
 * answered before, the app shows a "waking up" notice instead of leaving
 * visitors staring at a spinner.
 */

export type ServerState = 'unknown' | 'waking' | 'awake'

const WAKING_NOTICE_DELAY_MS = 3_000

let state: ServerState = 'unknown'
let wakingSince: number | null = null
let pending = 0
let wakingTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

const setState = (next: ServerState) => {
  if (next === state) return

  state = next
  wakingSince = next === 'waking' ? Date.now() : null
  listeners.forEach((listener) => listener())
}

export const serverStatus = {
  getState: () => state,
  /** When the "waking" notice appeared (ms since epoch), for a seconds counter. */
  getWakingSince: () => wakingSince,
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

/** Wrap a request to the API; ``answered`` means the server itself replied. */
export const trackServerRequest = async <T>(
  request: Promise<T>,
  answered: (result: T) => boolean = () => true,
): Promise<T> => {
  if (state === 'awake') return request

  pending += 1
  wakingTimer ??= setTimeout(() => {
    wakingTimer = null

    if (pending > 0 && state === 'unknown') setState('waking')
  }, WAKING_NOTICE_DELAY_MS)

  try {
    const result = await request

    if (answered(result)) setState('awake')

    return result
  } finally {
    pending -= 1

    if (pending === 0 && wakingTimer) {
      clearTimeout(wakingTimer)
      wakingTimer = null
    }

    // Every request failed (server unreachable): stop claiming it is waking;
    // the page's own error message takes over.
    if (pending === 0 && state === 'waking') setState('unknown')
  }
}
