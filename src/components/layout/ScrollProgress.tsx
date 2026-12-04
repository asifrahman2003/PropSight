/**
 * File: src/components/layout/ScrollProgress.tsx
 * Author: Asifur Rahman
 * Purpose: Thin bar under the navbar that shows reading progress.
 */

import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * A thin orange bar along the bottom edge of the navbar showing how far down
 * the page you've read. Updated directly from the scroll position (one frame
 * at a time), so it never lags or animates on its own.
 */
export function ScrollProgress() {
  const barRef = useRef<HTMLDivElement | null>(null)
  const { pathname } = useLocation()

  useEffect(() => {
    let frame = 0

    const update = () => {
      frame = 0
      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0
      if (barRef.current) barRef.current.style.transform = `scaleX(${progress})`
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    // Pages grow as their data loads; keep the bar honest.
    const observer = new ResizeObserver(schedule)
    observer.observe(document.body)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      observer.disconnect()
    }
  }, [pathname])

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -bottom-px h-[3px]">
      <div ref={barRef} className="h-full origin-left bg-ps-accent" style={{ transform: 'scaleX(0)' }} />
    </div>
  )
}
