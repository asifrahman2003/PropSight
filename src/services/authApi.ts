/**
 * File: src/services/authApi.ts
 * Author: Asifur Rahman
 * Purpose: API calls for accounts: sign up, sign in, current user and sign out.
 */

import {
  apiRequest,
  clearStoredAuthToken,
  hasApiBaseUrl,
  storeAuthToken,
} from './apiClient'

export type AuthUser = {
  id: string
  name: string
  email: string
  createdAt: string
}

export type AuthResponse = {
  user: AuthUser
  token: string
}

export type LoginInput = {
  email: string
  password: string
}

export type RegisterInput = LoginInput & {
  name: string
}

// Accounts only exist on the Flask API. When no API is configured, fail with
// a message that tells developers how to start it and visitors to retry.
const requireApi = () => {
  if (!hasApiBaseUrl) {
    throw new Error(
      import.meta.env.DEV
        ? 'Account features require the Flask API. Start it with npm run dev:all.'
        : 'Sign-in is temporarily unavailable. Please try again shortly.',
    )
  }
}

// Saves the bearer token to localStorage; apiRequest attaches it to every
// later call as an Authorization header.
const persistAuthResponse = (response: AuthResponse) => {
  storeAuthToken(response.token)
  return response.user
}

export const authApi = {
  register: async (input: RegisterInput) => {
    requireApi()
    const response = await apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return persistAuthResponse(response)
  },

  login: async (input: LoginInput) => {
    requireApi()
    const response = await apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return persistAuthResponse(response)
  },

  // Returns the user that owns the stored token; fails if it has expired.
  me: async () => {
    requireApi()
    const response = await apiRequest<{ user: AuthUser }>('/auth/me')
    return response.user
  },

  logout: async () => {
    try {
      if (hasApiBaseUrl) {
        await apiRequest<{ status: string }>('/auth/logout', { method: 'POST' })
      }
    } catch {
      // Local sign-out must still succeed if the API session already expired.
    } finally {
      clearStoredAuthToken()
    }
  },
}
