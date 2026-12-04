/**
 * File: src/hooks/useSiteStats.ts
 * Author: Asifur Rahman
 * Purpose: Shared fetch of the latest mortgage rate and market count.
 */

import { useEffect, useState } from 'react'
import { indicatorsApi } from '../services/indicatorsApi'
import { marketsApi } from '../services/marketsApi'

export type SiteStats = {
  /** Latest weekly Freddie Mac 30-year fixed rate, percent. */
  mortgageRate: number | null
  /** The survey week it comes from (YYYY-MM-DD). */
  rateObservedAt: string | null
  marketCount: number | null
  loaded: boolean
}

const EMPTY: SiteStats = { mortgageRate: null, rateObservedAt: null, marketCount: null, loaded: false }

// Fetched once per page load and shared by the navbar, footer and pages.
let cached: SiteStats | null = null
let pending: Promise<SiteStats> | null = null

const load = () =>
  (pending ??= Promise.all([
    indicatorsApi.getIndicators().catch(() => null),
    marketsApi.listMarkets('', { limit: 1 }).catch(() => null),
  ]).then(([indicators, markets]) => {
    const rate = indicators?.indicators.mortgageRate30
    cached = {
      mortgageRate: rate?.value ?? null,
      rateObservedAt: rate?.observedAt ?? null,
      marketCount: markets?.metadata.totalMarkets ?? null,
      loaded: true,
    }
    return cached
  }))

export const useSiteStats = (): SiteStats => {
  const [stats, setStats] = useState<SiteStats>(cached ?? EMPTY)

  useEffect(() => {
    if (cached) return

    let live = true
    void load().then((next) => {
      if (live) setStats(next)
    })

    return () => {
      live = false
    }
  }, [])

  return stats
}
