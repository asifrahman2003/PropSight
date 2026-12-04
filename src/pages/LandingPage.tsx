/**
 * File: src/pages/LandingPage.tsx
 * Author: Asifur Rahman
 * Purpose: Home page.
 */

import { useEffect, useState } from 'react'
import {
  AnalystBand,
  CtaBand,
  FeaturedMarkets,
  Hero,
  MetricsIndex,
  Workflow,
} from '../components/home/HomeSections'
import { MarketPulse } from '../components/home/MarketPulse'
import { Reveal } from '../components/ui/Reveal'
import { useWatchlist } from '../context/watchlist'
import { METRIC_COUNT } from '../data/metrics'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useSiteStats } from '../hooks/useSiteStats'
import { marketsApi } from '../services/marketsApi'
import type { HistoryPoint, MarketSummary } from '../types/market'

export const LandingPage = () => {
  useDocumentTitle()
  const stats = useSiteStats()
  const { isSaved, toggleSavedMarket } = useWatchlist()
  const [featured, setFeatured] = useState<MarketSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [rateHistory, setRateHistory] = useState<HistoryPoint[]>([])

  useEffect(() => {
    let cancelled = false

    // Only the three cards' markets, not the whole catalog.
    marketsApi
      .listMarkets('', { limit: 3 })
      .then(({ markets }) => {
        if (!cancelled) setFeatured(markets)
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Markets could not be loaded.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    marketsApi
      .getMortgageRateHistory()
      .then((history) => {
        if (!cancelled) setRateHistory(history.mortgageRate30)
      })
      // The readout still shows the latest rate without its history.
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <>
      <Hero
        mortgageRate={stats.mortgageRate}
        rateObservedAt={stats.rateObservedAt}
        rateHistory={rateHistory}
        marketCount={stats.marketCount}
        metricCount={METRIC_COUNT}
      />
      <Reveal>
        <MarketPulse />
      </Reveal>
      <FeaturedMarkets
        markets={featured}
        loading={loading}
        error={error}
        totalCount={stats.marketCount}
        isSaved={isSaved}
        onToggleSave={toggleSavedMarket}
      />
      <Reveal>
        <Workflow />
      </Reveal>
      <Reveal>
        <MetricsIndex />
      </Reveal>
      <Reveal>
        <AnalystBand />
      </Reveal>
      <Reveal>
        <CtaBand marketCount={stats.marketCount} />
      </Reveal>
    </>
  )
}
