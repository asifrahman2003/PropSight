import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import { marketsApi } from '../services/marketsApi'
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
  const [loadingSavedMarkets, setLoadingSavedMarkets] = useState(true)
  const [savedMarketsError, setSavedMarketsError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(savedMarketIds))
  }, [savedMarketIds])

  useEffect(() => {
    let cancelled = false

    const loadSavedMarkets = async () => {
      setLoadingSavedMarkets(true)
      setSavedMarketsError(null)

      try {
        const { savedMarketIds: nextSavedMarketIds } =
          await marketsApi.getSavedMarkets()

        if (!cancelled) {
          setSavedMarketIds(nextSavedMarketIds)
        }
      } catch (requestError) {
        if (!cancelled) {
          setSavedMarketsError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load saved markets.',
          )
        }
      } finally {
        if (!cancelled) {
          setLoadingSavedMarkets(false)
        }
      }
    }

    void loadSavedMarkets()

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const toggleSavedMarket = useCallback((marketId: string) => {
    const previousState = savedMarketIds
    const saved = previousState.includes(marketId)
    const nextState = saved
      ? previousState.filter((id) => id !== marketId)
      : [...previousState, marketId]

    setSavedMarketIds(nextState)

    const request = saved
      ? marketsApi.deleteSavedMarket(marketId)
      : marketsApi.saveMarket(marketId)

    request
      .then(({ savedMarketIds: confirmedSavedMarketIds }) => {
        setSavedMarketIds(confirmedSavedMarketIds)
        setSavedMarketsError(null)
      })
      .catch((requestError: unknown) => {
        setSavedMarketIds(previousState)
        setSavedMarketsError(
          requestError instanceof Error
            ? requestError.message
            : 'Unable to update saved markets.',
        )
      })
  }, [savedMarketIds])

  const reloadSavedMarkets = useCallback(() => {
    setReloadKey((currentKey) => currentKey + 1)
  }, [])

  const isSaved = useCallback(
    (marketId: string) => savedMarketIds.includes(marketId),
    [savedMarketIds],
  )

  const value = useMemo(
    () => ({
      savedMarketIds,
      loadingSavedMarkets,
      savedMarketsError,
      toggleSavedMarket,
      isSaved,
      reloadSavedMarkets,
    }),
    [
      savedMarketIds,
      loadingSavedMarkets,
      savedMarketsError,
      toggleSavedMarket,
      isSaved,
      reloadSavedMarkets,
    ],
  )

  return (
    <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>
  )
}
