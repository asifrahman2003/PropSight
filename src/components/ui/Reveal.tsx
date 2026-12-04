/**
 * File: src/components/ui/Reveal.tsx
 * Author: Asifur Rahman
 * Purpose: Fades content in the first time it scrolls into view.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Fades its content up the first time it scrolls into view (CSS: .ps-reveal).
 * `delay` (ms) staggers neighbours; reduced-motion users see it immediately.
 */
export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} className={`ps-reveal ${visible ? 'is-visible' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  )
}
