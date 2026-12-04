/**
 * File: src/components/layout/ServerWakeNotice.tsx
 * Author: Asifur Rahman
 * Purpose: Notice shown while the free API host wakes from sleep.
 */

import { useEffect, useState, useSyncExternalStore } from 'react'
import { serverStatus } from '../../services/serverStatus'
import { Container } from '../ui/primitives'

/** Shown while the sleeping API server starts (see services/serverStatus.ts). */
export const ServerWakeNotice = () => {
  const state = useSyncExternalStore(serverStatus.subscribe, serverStatus.getState)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (state !== 'waking') return

    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [state])

  if (state !== 'waking') return null

  const since = serverStatus.getWakingSince() ?? now
  // The notice appears after 3 seconds of waiting, so count from there.
  const seconds = Math.max(3, Math.round((now - since) / 1000) + 3)

  return (
    <div role="status" aria-live="polite" className="border-b border-ps-ink bg-ps-field">
      <Container className="flex items-start gap-3 py-3 text-sm sm:items-center">
        <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 animate-pulse rounded-full bg-ps-accent sm:mt-0" />
        <p className="leading-relaxed text-ps-ink-2">
          <span className="font-semibold text-ps-ink">Waking up the server…</span> PropSight runs on a free host that
          sleeps when nobody has visited for a while. The first load takes up to a minute; after that, pages are fast.{' '}
          <span className="ps-mono text-xs text-ps-muted">{seconds}s</span>
        </p>
      </Container>
    </div>
  )
}
