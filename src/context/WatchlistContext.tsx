/**
 * File: src/context/WatchlistContext.tsx
 * Author: Asifur Rahman
 * Purpose: Saved-markets state: browser storage for guests, synced to the account when signed in.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import { hasApiBaseUrl } from '../services/apiClient'
import { marketsApi } from '../services/marketsApi'
import { useAuth } from './auth'
import { WatchlistContext } from './watchlist'

const WATCHLIST_KEY = 'propsight.watchlist'

// Reads the guest watchlist from localStorage. Anything malformed (bad JSON,
// non-array, non-string ids) falls back to an empty list instead of crashing.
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
  const { user, loading: authLoading } = useAuth()
  const [savedMarketIds, setSavedMarketIds] = useState<string[]>(() =>
    getInitialSavedMarkets(),
  )
  const [loadingSavedMarkets, setLoadingSavedMarkets] = useState(true)
  const [savedMarketsError, setSavedMarketsError] = useState<string | null>(null)
  // Bumped by reloadSavedMarkets to force the load effect below to run again.
  const [reloadKey, setReloadKey] = useState(0)

  // Guests persist to localStorage. Signed-in users rely on the API instead,
  // so the guest copy is left untouched while they are signed in.
  useEffect(() => {
    if (!hasApiBaseUrl || !user) {
      localStorage.setItem(WATCHLIST_KEY, JSON.stringify(savedMarketIds))
    }
  }, [savedMarketIds, user])

  // Loads the watchlist whenever the signed-in user changes (or on reload).
  // The cancelled flag stops a slow response for a previous user from
  // overwriting the current state.
  useEffect(() => {
    let cancelled = false

    const loadSavedMarkets = async () => {
      // Wait until the session restore finishes, otherwise a returning user
      // would briefly be treated as a guest.
      if (authLoading) return

      if (!hasApiBaseUrl || !user) {
        setSavedMarketIds(getInitialSavedMarkets())
        setLoadingSavedMarkets(false)
        setSavedMarketsError(null)
        return
      }

      setLoadingSavedMarkets(true)
      setSavedMarketsError(null)

      try {
        let { savedMarketIds: nextSavedMarketIds } =
          await marketsApi.getSavedMarkets()
        // Merge markets saved as a guest into the account on sign in, then
        // re-fetch so the list reflects what the server actually stored.
        const guestMarketIds = getInitialSavedMarkets()
        const unsyncedMarketIds = guestMarketIds.filter(
          (marketId) => !nextSavedMarketIds.includes(marketId),
        )

        if (unsyncedMarketIds.length > 0) {
          await Promise.all(
            unsyncedMarketIds.map((marketId) => marketsApi.saveMarket(marketId)),
          )
          nextSavedMarketIds = (await marketsApi.getSavedMarkets()).savedMarketIds
        }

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
  }, [authLoading, reloadKey, user])

  // Optimistic toggle: the UI updates immediately. For signed-in users the
  // server's confirmed list replaces it, and a failed request rolls back.
  const toggleSavedMarket = useCallback((marketId: string) => {
    const previousState = savedMarketIds
    const saved = previousState.includes(marketId)
    const nextState = saved
      ? previousState.filter((id) => id !== marketId)
      : [...previousState, marketId]

    setSavedMarketIds(nextState)

    // Guests stop here; the localStorage effect above persists the change.
    if (!hasApiBaseUrl || !user) return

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
  }, [savedMarketIds, user])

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
