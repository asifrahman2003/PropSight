/**
 * File: src/context/auth.ts
 * Author: Asifur Rahman
 * Purpose: Account context type and the useAuth hook.
 */

import { createContext, useContext } from 'react'
import type { AuthUser, LoginInput, RegisterInput } from '../services/authApi'

export type AuthContextValue = {
  user: AuthUser | null
  loading: boolean
  authError: string | null
  login: (input: LoginInput) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: () => Promise<void>
  clearAuthError: () => void
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export const useAuth = () => {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }

  return context
}
