import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import { WatchlistContext } from './watchlist'

const WATCHLIST_KEY = 'propsight.watchlist'

const getInitialSavedMarkets = () => {
  if (typeof window === 'undefined') {
    return []
  }

  const rawValue = localStorage.getItem(WATCHLIST_KEY)

  if (!rawValue) {
    return []
  }

  try {
    const parsed = JSON.parse(rawValue)

    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === 'string')
      : []
  } catch {
    return []
  }
}

export const WatchlistProvider = ({ children }: PropsWithChildren) => {
  const [savedMarketIds, setSavedMarketIds] = useState<string[]>(() =>
    getInitialSavedMarkets(),
  )

  useEffect(() => {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(savedMarketIds))
  }, [savedMarketIds])

  const toggleSavedMarket = useCallback((marketId: string) => {
    setSavedMarketIds((previousState) =>
      previousState.includes(marketId)
        ? previousState.filter((id) => id !== marketId)
        : [...previousState, marketId],
    )
  }, [])

  const isSaved = useCallback(
    (marketId: string) => savedMarketIds.includes(marketId),
    [savedMarketIds],
  )

  const value = useMemo(
    () => ({
      savedMarketIds,
      toggleSavedMarket,
      isSaved,
    }),
    [savedMarketIds, toggleSavedMarket, isSaved],
  )

  return (
    <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>
  )
}
