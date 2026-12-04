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
  const [loading, setLoading] = useState(
    hasApiBaseUrl && Boolean(getStoredAuthToken()),
  )
  const [authError, setAuthError] = useState<string | null>(null)

  useEffect(() => {
    if (!hasApiBaseUrl || !getStoredAuthToken()) {
      return
    }

    let cancelled = false

    authApi
      .me()
      .then((nextUser) => {
        if (!cancelled) setUser(nextUser)
      })
      .catch(() => {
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

    try {
      await authApi.logout()
    } finally {
      setUser(null)
      setLoading(false)
    }
  }, [])

  const clearAuthError = useCallback(() => setAuthError(null), [])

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
