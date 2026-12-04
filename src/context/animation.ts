/**
 * File: src/context/animation.ts
 * Author: Asifur Rahman
 * Purpose: Animation settings type, defaults and the useAnimationSettings hook.
 */

import { createContext, useContext } from 'react'

export type AnimationSettings = {
  reducedMotion: boolean
  durations: {
    instant: number
    quick: number
    reveal: number
    metric: number
    chartDraw: number
    palette: number
    marker: number
  }
  easings: {
    soft: string
    standard: string
    emphasis: string
    chart: 'ease' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'linear'
  }
  stagger: {
    tight: number
    normal: number
    relaxed: number
  }
}

// Durations and stagger delays are in milliseconds. The soft, standard and
// emphasis easings use anime.js-style names (out(n) is an ease-out of power n);
// chart uses a CSS keyword because Recharts expects one.
export const defaultAnimationSettings: AnimationSettings = {
  reducedMotion: false,
  durations: {
    instant: 0,
    quick: 180,
    reveal: 420,
    metric: 720,
    chartDraw: 950,
    palette: 240,
    marker: 680,
  },
  easings: {
    soft: 'out(2)',
    standard: 'out(3)',
    emphasis: 'out(4)',
    chart: 'ease-out',
  },
  stagger: {
    tight: 45,
    normal: 75,
    relaxed: 90,
  },
}

// Defaults to full motion so components still work if rendered outside
// AnimationProvider.
export const AnimationContext = createContext<AnimationSettings>(
  defaultAnimationSettings,
)

export const useAnimationSettings = () => useContext(AnimationContext)
