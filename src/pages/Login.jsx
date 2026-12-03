import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { useAuth } from '../lib/AuthContext'
import logo from '../assets/logo.jpg'

function friendlyError(error) {
  if (error?.status === 400 || error?.code === 'invalid_credentials') {
    return 'Invalid email or password.'
  }
  if (error?.status === 429) {
    return 'Too many attempts. Please wait a few minutes and try again.'
  }
  if (error?.name === 'AuthRetryableFetchError') {
    return 'Cannot reach the server. Check your connection and try again.'
  }
  return error?.message || 'Could not sign in. Please try again.'
}

const inputClass =
  'min-h-11 w-full rounded-lg border border-slate-300 px-4 py-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 disabled:opacity-60 sm:text-sm'

export default function Login() {
  const { user, loading, login } = useAuth()
  const location = useLocation()
  const redirectTo = location.state?.from?.pathname ?? '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // Already signed in (or just signed in): go to the app
  if (!loading && user) {
    return <Navigate to={redirectTo} replace />
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setSubmitting(true)
    setError('')

    try {
      await login(email.trim(), password)
      // The redirect happens automatically once the user is set.
    } catch (err) {
      console.error('Sign in failed:', err)
      setError(friendlyError(err))
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface p-4 sm:p-6">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src={logo}
            alt=""
            className="h-24 w-24 object-contain sm:h-28 sm:w-28"
          />
          <h1 className="mt-3 text-2xl font-bold text-brand-900">
            ChurchReport
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Sign in to manage your church reports.
          </p>
        </div>

        <form className="space-y-5" onSubmit={handleSubmit}>
          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Email address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={submitting}
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={submitting}
              className={inputClass}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || loading}
            className="min-h-11 w-full rounded-lg bg-brand-600 px-4 py-3 font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500">
          Secure access for authorized church users
        </p>
      </section>
    </main>
  )
}
