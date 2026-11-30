import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff, Info, Loader2, LockKeyhole, Mail } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Logo } from '../components/ui/Logo'

/**
 * Sign-in entry point.
 *
 * The form, its validation and its states are real. The actual call to
 * Supabase Auth is added in Phase 4 — until the Supabase keys are configured,
 * submitting shows an honest "not connected yet" notice rather than
 * pretending to sign anyone in.
 */
export function SignInPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setNotice(null)

    // Basic client-side checks. The server validates again — the browser is
    // never the only thing standing between a user and the database.
    if (!email.trim() || !password) {
      setError('Enter both your school email address and your password.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('That does not look like a valid email address.')
      return
    }

    setSubmitting(true)
    window.setTimeout(() => {
      setSubmitting(false)
      setNotice(
        'Authentication is not connected yet. Supabase Auth is wired up in the next phase, once the project URL and anon key are configured.',
      )
    }, 450)
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* --- Left: brand panel (hidden on small screens) --- */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink-900 p-10 text-white lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_20%_10%,rgba(42,178,189,0.16),transparent_70%)]"
        />
        <div className="relative">
          <Logo tone="light" />
        </div>

        <div className="relative max-w-md">
          <h1 className="text-[2rem] leading-tight font-semibold">
            Keep every school repair under control.
          </h1>
          <p className="mt-4 leading-relaxed text-white/65">
            Report a fault, follow its progress, pick up an assigned job, or manage the school
            assets and stock — all from one signed-in account.
          </p>
        </div>

        <p className="relative text-xs text-white/45">
          Accounts are created by your school administrator.
        </p>
      </aside>

      {/* --- Right: the form --- */}
      <main className="flex items-center justify-center px-5 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink-900"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Back to home
          </Link>

          <div className="mt-8 lg:hidden">
            <Logo />
          </div>

          <h2 className="mt-6 text-[1.75rem] font-semibold text-ink-900">Sign in</h2>
          <p className="mt-2 text-[0.9375rem] text-muted">
            Use the school account your administrator issued to you.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-ink-900">
                School email address
              </label>
              <div className="relative mt-1.5">
                <Mail
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
                />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@school.edu"
                  className="h-11 w-full rounded-lg border border-line-strong bg-white pr-3 pl-9 text-[0.9375rem] text-ink-900 focus:border-teal-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-ink-900">
                Password
              </label>
              <div className="relative mt-1.5">
                <LockKeyhole
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
                />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-11 w-full rounded-lg border border-line-strong bg-white pr-11 pl-9 text-[0.9375rem] text-ink-900 focus:border-teal-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1.5 text-muted hover:bg-porcelain-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-status-urgent-bg px-3.5 py-2.5 text-sm text-status-urgent-fg"
              >
                {error}
              </p>
            )}

            {notice && (
              <p
                role="status"
                className="flex gap-2.5 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-sm text-status-open-fg"
              >
                <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{notice}</span>
              </p>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting && <Loader2 size={17} className="animate-spin" aria-hidden="true" />}
              {submitting ? 'Checking...' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-6 text-sm text-muted">
            Forgotten your password or need an account? Contact your school administrator — accounts
            and roles are managed inside the platform.
          </p>
        </div>
      </main>
    </div>
  )
}
