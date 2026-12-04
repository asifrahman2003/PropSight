/**
 * File: src/pages/AuthPage.tsx
 * Author: Asifur Rahman
 * Purpose: Sign-in and create-account pages.
 */

import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Logo } from '../components/layout/Navbar'
import { useAuth } from '../context/auth'
import { METRIC_COUNT } from '../data/metrics'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useSiteStats } from '../hooks/useSiteStats'
import { fmtDay } from '../lib/format'
import { hasApiBaseUrl } from '../services/apiClient'

type AuthMode = 'login' | 'register'

const inputClass =
  'ps-focus h-[52px] border border-ps-line-strong bg-ps-field px-3.5 text-base text-ps-ink outline-none focus:border-ps-ink placeholder:text-ps-muted'

const AuthPage = ({ mode }: { mode: AuthMode }) => {
  const isRegister = mode === 'register'
  useDocumentTitle(isRegister ? 'Create an account' : 'Sign in')
  const { user, loading, authError, login, register, logout, clearAuthError } = useAuth()
  const stats = useSiteStats()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    clearAuthError()
  }, [clearAuthError, mode])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    try {
      if (isRegister) await register({ name, email, password })
      else await login({ email, password })
      navigate('/dashboard')
    } catch {
      // AuthProvider exposes the request error in the page state.
    }
  }

  return (
    <div className="ps-sans flex min-h-screen flex-wrap bg-ps-bg text-ps-ink">
      {/* Form side */}
      <section className="flex min-w-0 flex-[1_1_560px] flex-col px-4 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="PropSight home" className="ps-focus flex items-center gap-2.5">
            <Logo />
            <span className="text-[19px] font-semibold tracking-[-0.02em]">PropSight</span>
          </Link>
          <Link to="/" className="ps-focus text-sm font-medium underline-offset-4 hover:underline">
            ← Back to site
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-12">
          {user ? (
            <div className="flex w-full max-w-[420px] flex-col gap-5">
              <span className="ps-eyebrow">Account</span>
              <h1 className="text-[40px] font-semibold leading-none tracking-[-0.04em]">Signed in as {user.name}</h1>
              <p className="text-ps-ink-2">{user.email}</p>
              <Link to="/dashboard" className="ps-focus flex h-[52px] items-center justify-center bg-ps-ink font-semibold text-white ps-sweep-dark">
                Open your saved markets <span className="ps-arrow" aria-hidden="true">→</span>
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="ps-focus h-[52px] border border-ps-ink font-medium ps-sweep"
              >
                Sign out
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex w-full max-w-[420px] flex-col gap-5">
              <div className="flex flex-col gap-2.5">
                <span className="ps-eyebrow">Account</span>
                <h1 className="text-[44px] font-semibold leading-none tracking-[-0.04em]">
                  {isRegister ? 'Create an account' : 'Sign in'}
                </h1>
                <p className="text-ps-ink-2">
                  {isRegister
                    ? 'Free. Keep saved markets on every device and ask the AI analyst up to 20 questions a day.'
                    : 'Keep saved markets on every device, and ask the AI analyst more questions each day.'}
                </p>
              </div>

              {!hasApiBaseUrl ? (
                <p className="border border-ps-ink bg-ps-field px-4 py-3 text-sm text-ps-ink-2">
                  Sign-in is temporarily unavailable. You can still save markets; they’re kept in this browser until you sign in.
                </p>
              ) : null}

              {isRegister ? (
                <div className="flex flex-col gap-2">
                  <label htmlFor="auth-name" className="text-[13px] font-medium text-ps-ink-2">
                    Name
                  </label>
                  <input
                    id="auth-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    required
                    minLength={2}
                    className={inputClass}
                  />
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                <label htmlFor="auth-email" className="text-[13px] font-medium text-ps-ink-2">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                  className={inputClass}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="auth-password" className="text-[13px] font-medium text-ps-ink-2">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  required
                  minLength={8}
                  className={inputClass}
                />
                {isRegister ? <span className="ps-mono text-xs text-ps-muted">At least 8 characters</span> : null}
              </div>

              {authError ? (
                <p role="alert" className="border border-ps-neg bg-ps-field px-4 py-3 text-sm text-ps-neg">
                  {authError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={loading || !hasApiBaseUrl}
                className="ps-focus h-[52px] bg-ps-ink font-semibold text-white ps-sweep-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
              </button>

              <div className="ps-mono flex items-center gap-3 text-[11px] text-ps-muted">
                <span className="h-px flex-1 bg-ps-line-strong" />
                {isRegister ? 'ALREADY HAVE AN ACCOUNT?' : 'NEW HERE?'}
                <span className="h-px flex-1 bg-ps-line-strong" />
              </div>
              <Link
                to={isRegister ? '/login' : '/register'}
                className="ps-focus flex h-[52px] items-center justify-center border border-ps-ink font-medium ps-sweep"
              >
                {isRegister ? 'Sign in instead' : 'Create a free account'}
              </Link>
              {/* Placeholder until social sign-in (Clerk) is wired up. */}
              <p className="flex items-center justify-center gap-2 border border-dashed border-ps-line-strong px-4 py-3 text-center text-[13px] text-ps-muted">
                <span className="ps-mono border border-ps-ink px-1.5 py-px text-[10px] tracking-[0.1em] text-ps-ink">SOON</span>
                Sign in with Google and GitHub is coming soon.
              </p>
              <p className="text-center text-[13px] text-ps-muted">
                By continuing you agree to the{' '}
                <Link to="/terms" className="underline underline-offset-2">
                  Terms
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="underline underline-offset-2">
                  Privacy policy
                </Link>
                .
              </p>
            </form>
          )}
        </div>
      </section>

      {/* Readout side (hidden on small screens) */}
      <aside aria-label="Market readout" className="hidden min-w-0 flex-[1_1_480px] flex-col justify-between bg-ps-ink p-10 text-ps-dark-text lg:flex">
        <div className="ps-mono flex justify-between text-xs tracking-[0.12em] text-[#B5B3AD]">
          <span>READOUT</span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ps-accent" />
            WEEKLY
          </span>
        </div>
        <div className="flex flex-col gap-8">
          <div>
            <div className="ps-mono text-xs uppercase tracking-[0.1em] text-ps-dark-muted">
              30-yr fixed{stats.rateObservedAt ? ` · week of ${fmtDay(stats.rateObservedAt)}` : ''}
            </div>
            <div className="ps-mono text-[96px] leading-none tracking-[-0.05em] text-white xl:text-[120px]">
              {stats.mortgageRate != null ? stats.mortgageRate.toFixed(2) : '…'}
              <span className="text-[0.47em] text-ps-dark-muted">%</span>
            </div>
          </div>
          <div className="grid grid-cols-2 border-t border-ps-dark-line">
            <div className="border-r border-ps-dark-line py-5">
              <div className="ps-mono text-[36px] text-white">{stats.marketCount ?? '…'}</div>
              <div className="text-sm text-ps-dark-muted">markets tracked</div>
            </div>
            <div className="py-5 pl-6">
              <div className="ps-mono text-[36px] text-white">{METRIC_COUNT}</div>
              <div className="text-sm text-ps-dark-muted">metrics per market</div>
            </div>
          </div>
        </div>
        <div className="text-[13px] text-ps-dark-muted">Source: Freddie Mac PMMS. For research and educational use.</div>
      </aside>
    </div>
  )
}

export const LoginPage = () => <AuthPage mode="login" />

export const RegisterPage = () => <AuthPage mode="register" />
