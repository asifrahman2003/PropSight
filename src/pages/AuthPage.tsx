import { ArrowRight, LockKeyhole, LogOut, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorState } from '../components/shared/AsyncState'
import { useAuth } from '../context/auth'
import { hasApiBaseUrl } from '../services/apiClient'

type AuthMode = 'login' | 'register'

type AuthPageProps = {
  mode: AuthMode
}

const AuthPage = ({ mode }: AuthPageProps) => {
  const { user, loading, authError, login, register, logout, clearAuthError } =
    useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const navigate = useNavigate()
  const isRegister = mode === 'register'

  useEffect(() => {
    clearAuthError()
  }, [clearAuthError, mode])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    try {
      if (isRegister) {
        await register({ name, email, password })
      } else {
        await login({ email, password })
      }

      navigate('/dashboard')
    } catch {
      // AuthProvider exposes the request error in the page state.
    }
  }

  if (user) {
    return (
      <section className="mx-auto max-w-xl border border-white/10 bg-black p-5 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
          Account
        </p>
        <h1 className="mt-3 font-heading text-3xl font-semibold text-white">
          Signed in as {user.name}
        </h1>
        <p className="mt-2 text-sm text-zinc-500">{user.email}</p>
        <div className="mt-7 grid gap-3 sm:grid-cols-2">
          <Link
            to="/dashboard"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[6px] bg-white px-4 text-sm font-semibold text-black"
          >
            Open watchlist
            <ArrowRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[6px] border border-white/15 text-sm font-semibold text-zinc-300"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="mx-auto grid max-w-4xl overflow-hidden border border-white/10 bg-black lg:grid-cols-[0.9fr_1.1fr]">
      <div className="fine-grid border-b border-white/10 p-6 sm:p-8 lg:border-r lg:border-b-0">
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/5">
          <LockKeyhole className="h-4 w-4 text-zinc-300" />
        </div>
        <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-zinc-600">
          PropSight Account
        </p>
        <h1 className="mt-3 font-heading text-3xl font-semibold leading-tight text-white sm:text-4xl">
          {isRegister ? 'Build a market watchlist.' : 'Return to your markets.'}
        </h1>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-zinc-500">
          Save markets across devices and keep your investment research organized
          under one secure account.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="p-5 sm:p-8">
        <p className="font-heading text-xl font-semibold text-white">
          {isRegister ? 'Create your account' : 'Sign in'}
        </p>
        <p className="mt-2 text-sm text-zinc-500">
          {isRegister ? 'Already registered?' : 'New to PropSight?'}{' '}
          <Link
            to={isRegister ? '/login' : '/register'}
            className="font-medium text-white underline decoration-white/30 underline-offset-4"
          >
            {isRegister ? 'Sign in' : 'Create an account'}
          </Link>
        </p>

        {!hasApiBaseUrl ? (
          <div className="mt-5 border border-amber-400/20 bg-amber-950/15 p-4 text-sm leading-relaxed text-amber-100/80">
            Start the Flask-backed frontend with `npm run dev:frontend:api` to use
            account features. Guest watchlists continue to work locally.
          </div>
        ) : null}

        <div className="mt-6 space-y-4">
          {isRegister ? (
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                Name
              </span>
              <div className="relative mt-2">
                <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" />
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  minLength={2}
                  required
                  className="h-12 w-full rounded-[6px] border border-white/15 bg-black pl-11 pr-4 text-base text-white outline-none transition focus:border-white/40"
                  placeholder="Your name"
                />
              </div>
            </label>
          ) : null}

          <label className="block">
            <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Email
            </span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
              className="mt-2 h-12 w-full rounded-[6px] border border-white/15 bg-black px-4 text-base text-white outline-none transition focus:border-white/40"
              placeholder="you@example.com"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Password
            </span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              minLength={8}
              required
              className="mt-2 h-12 w-full rounded-[6px] border border-white/15 bg-black px-4 text-base text-white outline-none transition focus:border-white/40"
              placeholder="At least 8 characters"
            />
          </label>
        </div>

        {authError ? (
          <div className="mt-5">
            <ErrorState title="Account request failed" message={authError} />
          </div>
        ) : null}

        <button
          type="submit"
          disabled={loading || !hasApiBaseUrl}
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[6px] bg-white px-5 text-sm font-semibold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading
            ? 'Please wait...'
            : isRegister
              ? 'Create account'
              : 'Sign in'}
          {!loading ? <ArrowRight className="h-4 w-4" /> : null}
        </button>
      </form>
    </section>
  )
}

export const LoginPage = () => <AuthPage mode="login" />

export const RegisterPage = () => <AuthPage mode="register" />
