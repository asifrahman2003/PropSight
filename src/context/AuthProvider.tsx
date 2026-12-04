/**
 * File: src/context/AuthProvider.tsx
 * Author: Asifur Rahman
 * Purpose: Account state: sign in, sign up, sign out and restoring the session.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import {
  authApi,
  type AuthUser,
  type LoginInput,
  type RegisterInput,
} from '../services/authApi'
import {
  clearStoredAuthToken,
  getStoredAuthToken,
  hasApiBaseUrl,
} from '../services/apiClient'
import { AuthContext } from './auth'

export const AuthProvider = ({ children }: PropsWithChildren) => {
  const [user, setUser] = useState<AuthUser | null>(null)
  // Start in a loading state only when there is a saved token to check, so
  // guests and API-less builds never flash a spinner.
  const [loading, setLoading] = useState(
    hasApiBaseUrl && Boolean(getStoredAuthToken()),
  )
  const [authError, setAuthError] = useState<string | null>(null)

  // Restore the session on first load: ask the API who owns the stored token.
  useEffect(() => {
    if (!hasApiBaseUrl || !getStoredAuthToken()) {
      return
    }

    // Guards against setting state after unmount (or a StrictMode remount)
    // when the /auth/me request resolves late.
    let cancelled = false

    authApi
      .me()
      .then((nextUser) => {
        if (!cancelled) setUser(nextUser)
      })
      .catch(() => {
        // An expired or revoked token is dropped so later requests go out as a guest.
        clearStoredAuthToken()
        if (!cancelled) setUser(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  // Shared wrapper for sign in and sign up. It stores the error for the form
  // to display and also rethrows, so callers can skip their success path.
  const runAuthRequest = useCallback(
    async (request: () => Promise<AuthUser>) => {
      setLoading(true)
      setAuthError(null)

      try {
        setUser(await request())
      } catch (requestError) {
        const message =
          requestError instanceof Error
            ? requestError.message
            : 'Unable to complete authentication.'
        setAuthError(message)
        throw requestError
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  const login = useCallback(
    (input: LoginInput) => runAuthRequest(() => authApi.login(input)),
    [runAuthRequest],
  )

  const register = useCallback(
    (input: RegisterInput) => runAuthRequest(() => authApi.register(input)),
    [runAuthRequest],
  )

  const logout = useCallback(async () => {
    setLoading(true)
    setAuthError(null)

    // authApi.logout never throws on API failure, and the user is cleared
    // locally either way, so sign out always works.
    try {
      await authApi.logout()
    } finally {
      setUser(null)
      setLoading(false)
    }
  }, [])

  const clearAuthError = useCallback(() => setAuthError(null), [])

  // Memoised so consumers only re-render when auth state actually changes.
  const value = useMemo(
    () => ({
      user,
      loading,
      authError,
      login,
      register,
      logout,
      clearAuthError,
    }),
    [
      user,
      loading,
      authError,
      login,
      register,
      logout,
      clearAuthError,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
