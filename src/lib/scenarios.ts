/**
 * File: src/lib/scenarios.ts
 * Author: Asifur Rahman
 * Purpose: Calculator scenarios saved in the browser.
 */

import { useSyncExternalStore } from 'react'
import type { InvestmentInputs } from '../utils/investment'

/** A calculator scenario saved in this browser (localStorage). */
export type SavedScenario = {
  id: string
  savedAt: string
  /** Where the numbers came from, e.g. "Cleveland, OH", if loaded from a market. */
  label: string | null
  inputs: InvestmentInputs
  loanTermYears: number
}

const KEY = 'propsight.scenarios'
const MAX_SCENARIOS = 24
const listeners = new Set<() => void>()
let cache: SavedScenario[] | null = null

const read = (): SavedScenario[] => {
  if (cache) return cache
  try {
    cache = JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedScenario[]
  } catch {
    cache = []
  }
  return cache
}

const write = (next: SavedScenario[]) => {
  cache = next
  localStorage.setItem(KEY, JSON.stringify(next))
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  // Another tab saved or removed one.
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) {
      cache = null
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export const scenarioStore = {
  save: (scenario: Omit<SavedScenario, 'id' | 'savedAt'>) => {
    const entry: SavedScenario = { ...scenario, id: crypto.randomUUID(), savedAt: new Date().toISOString() }
    write([entry, ...read()].slice(0, MAX_SCENARIOS))
    return entry
  },
  remove: (id: string) => write(read().filter((scenario) => scenario.id !== id)),
}

export const useSavedScenarios = () => useSyncExternalStore(subscribe, read, () => [])
