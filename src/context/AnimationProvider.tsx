/**
 * File: src/context/AnimationProvider.tsx
 * Author: Asifur Rahman
 * Purpose: Provides animation timings, honouring the reduced-motion setting.
 */

import { useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import {
  AnimationContext,
  defaultAnimationSettings,
  type AnimationSettings,
} from './animation'

// Read the OS setting synchronously so the first render already respects it.
const getInitialReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const AnimationProvider = ({ children }: PropsWithChildren) => {
  const [reducedMotion, setReducedMotion] = useState(getInitialReducedMotion)

  // Follow live changes to the setting while the page is open. The cleanup
  // removes the listener so it does not leak on unmount.
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

    const handleChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches)
    }

    mediaQuery.addEventListener('change', handleChange)

    return () => {
      mediaQuery.removeEventListener('change', handleChange)
    }
  }, [])

  const value = useMemo<AnimationSettings>(
    () => ({
      ...defaultAnimationSettings,
      reducedMotion,
      // With reduced motion every duration drops to 0 ms, so components can
      // keep the same animation code and it simply finishes instantly.
      durations: {
        ...defaultAnimationSettings.durations,
        ...(reducedMotion
          ? {
              quick: 0,
              reveal: 0,
              metric: 0,
              chartDraw: 0,
              palette: 0,
              marker: 0,
            }
          : {}),
      },
    }),
    [reducedMotion],
  )

  return (
    <AnimationContext.Provider value={value}>
      {children}
    </AnimationContext.Provider>
  )
}
