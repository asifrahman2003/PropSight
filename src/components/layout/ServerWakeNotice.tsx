import { Loader2 } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { serverStatus } from '../../services/serverStatus'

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
    <div
      role="status"
      aria-live="polite"
      className="border-b border-amber-400/20 bg-amber-950/30 text-amber-100"
    >
      <div className="mx-auto flex w-full max-w-[1232px] items-start gap-3 px-4 py-3 text-sm sm:items-center sm:px-6 md:px-8 lg:px-12">
        <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-amber-300 sm:mt-0" />
        <p className="leading-relaxed">
          <span className="font-medium">Waking up the server…</span>{' '}
          <span className="text-amber-100/70">
            PropSight runs on a free host that sleeps when nobody has visited for a while.
            The first load takes up to a minute; after that, pages are fast.
          </span>{' '}
          <span className="font-mono text-xs text-amber-200/60">{seconds}s</span>
        </p>
      </div>
    </div>
  )
}
