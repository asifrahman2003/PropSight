/**
 * File: src/components/layout/BackToTop.tsx
 * Author: Asifur Rahman
 * Purpose: Floating button that returns to the top of long pages.
 */

import { ArrowUp } from 'lucide-react'
import { useEffect, useState } from 'react'

/** Appears once the page is scrolled well down; returns to the top. */
export function BackToTop() {
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const onScroll = () => setShown(window.scrollY > 600)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const toTop = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
    // Move keyboard focus back to the top too.
    document.getElementById('main')?.focus({ preventScroll: true })
  }

  return (
    <button
      type="button"
      onClick={toTop}
      aria-label="Back to top"
      title="Back to top"
      tabIndex={shown ? 0 : -1}
      aria-hidden={!shown}
      className={`ps-back-to-top ps-focus fixed bottom-6 right-4 z-40 flex h-12 w-12 items-center justify-center border border-ps-ink bg-ps-surface text-ps-ink shadow-[0_8px_24px_rgba(0,0,0,0.12)] transition-[opacity,transform,bottom] duration-300 hover:bg-ps-ink hover:text-white md:right-6 ${
        shown ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'
      }`}
    >
      <ArrowUp size={20} aria-hidden="true" />
    </button>
  )
}
