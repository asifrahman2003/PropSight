/**
 * File: src/context/watchlist.ts
 * Author: Asifur Rahman
 * Purpose: Saved-markets context type and the useWatchlist hook.
 */

import { createContext, useContext } from 'react'

export type WatchlistContextValue = {
  savedMarketIds: string[]
  loadingSavedMarkets: boolean
  savedMarketsError: string | null
  isSaved: (marketId: string) => boolean
  toggleSavedMarket: (marketId: string) => void
  reloadSavedMarkets: () => void
}

export const WatchlistContext = createContext<WatchlistContextValue | undefined>(
  undefined,
)

export const useWatchlist = () => {
  const context = useContext(WatchlistContext)

  if (!context) {
    throw new Error('useWatchlist must be used within WatchlistProvider')
  }

  return context
}
