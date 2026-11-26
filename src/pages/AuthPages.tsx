import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'

import { api } from '../api/client'
import { useAuth } from '../auth/context'
import { Orb } from '../components/art'
import { Button, ButtonLink, Card, ErrorBox, Field, Notice, PageTitle, Spinner } from '../components/ui'
import { useI18n } from '../i18n/context'
import { safeNext } from '../lib/links'

function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="relative isolate mx-auto max-w-md pt-4 sm:pt-10">
      <Orb category="meetup" className="absolute -top-6 -right-10 -z-10 size-48 animate-float opacity-90 sm:-right-24" />
      <Orb category="concert" className="absolute bottom-10 -left-16 -z-10 size-28 animate-float [animation-delay:-3s] sm:-left-24" />
      <Card className="animate-pop space-y-5 rounded-3xl bg-white/85 p-6 backdrop-blur-xl sm:p-8">
        <PageTitle title={title} />
        <h1 className="text-3xl font-semibold tracking-[-0.03em]">{title}</h1>
        {children}
      </Card>
    </div>
  )
}

function useSubmit() {
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  return { error, busy, run }
}

export function LoginPage() {
  const { t } = useI18n()
  const { user, login } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safeNext(params.get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { error, busy, run } = useSubmit()

  if (user) return <Navigate to={next} replace />

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(async () => {
      await login(email, password)
      navigate(next, { replace: true })
    })
  }

  return (
    <AuthCard title={t('auth.loginTitle')}>
      <form onSubmit={submit} className="space-y-3">
        <Field label={t('auth.email')} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field
          label={t('auth.password')}
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error !== null && <ErrorBox error={error} />}
        <Button type="submit" className="w-full" disabled={busy}>
          {t('auth.loginSubmit')}
        </Button>
      </form>
      <div className="flex justify-between text-sm">
        <Link to="/forgot-password" className="text-stone-950 underline decoration-stone-300 underline-offset-4 hover:decoration-stone-950">
          {t('auth.forgot')}
        </Link>
        <span>
          {t('auth.noAccount')}{' '}
          <Link to={`/register?next=${encodeURIComponent(next)}`} className="font-semibold text-stone-950 underline decoration-stone-300 underline-offset-4 hover:decoration-stone-950">
            {t('nav.register')}
          </Link>
        </span>
      </div>
    </AuthCard>
  )
}

export function RegisterPage() {
  const { t, locale } = useI18n()
  const { register } = useAuth()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '' })
  const [done, setDone] = useState(false)
  const { error, busy, run } = useSubmit()
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })

  if (done) {
    return (
      <AuthCard title={t('auth.checkEmailTitle')}>
        <p className="text-stone-700">{t('auth.checkEmailBody', { email: form.email })}</p>
        {import.meta.env.DEV && <Notice>{t('auth.devMailpit')}</Notice>}
        <ButtonLink to={next} className="w-full">
          {next === '/' ? t('nav.events') : t('event.register')}
        </ButtonLink>
      </AuthCard>
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(async () => {
      await register({ ...form, locale })
      setDone(true)
    })
  }

  return (
    <AuthCard title={t('auth.registerTitle')}>
      <form onSubmit={submit} className="space-y-3">
        <Field label={t('auth.fullName')} required autoComplete="name" value={form.full_name} onChange={set('full_name')} />
        <Field label={t('auth.email')} type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
        <Field
          label={`${t('auth.phone')} (${t('common.optional')})`}
          type="tel"
          autoComplete="tel"
          value={form.phone}
          onChange={set('phone')}
        />
        <Field
          label={t('auth.password')}
          hint={t('auth.passwordHint')}
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={form.password}
          onChange={set('password')}
        />
        {error !== null && <ErrorBox error={error} />}
        <Button type="submit" className="w-full" disabled={busy}>
          {t('auth.registerSubmit')}
        </Button>
      </form>
      <p className="text-sm">
        {t('auth.haveAccount')}{' '}
        <Link to={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-stone-950 underline decoration-stone-300 underline-offset-4 hover:decoration-stone-950">
          {t('nav.login')}
        </Link>
      </p>
    </AuthCard>
  )
}

// Target of the confirmation link in the verification email.
export function VerifyEmailPage() {
  const { t } = useI18n()
  const { user, reloadUser } = useAuth()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [state, setState] = useState<'pending' | 'ok' | unknown>('pending')
  const started = useRef(false)

  useEffect(() => {
    // The token is single-use: StrictMode must not send it twice.
    if (started.current) return
    started.current = true
    // Keep React Router's history state (key/idx); only drop the query.
    window.history.replaceState(window.history.state, '', window.location.pathname)
    api.verifyEmail(token).then(
      () => {
        setState('ok')
        if (user) reloadUser().catch(() => {})
      },
      (e: unknown) => setState(e),
    )
  }, [token, user, reloadUser])

  return (
    <AuthCard title={t('auth.checkEmailTitle')}>
      {state === 'pending' ? (
        <Spinner />
      ) : state === 'ok' ? (
        <Notice tone="success">{t('auth.verified')}</Notice>
      ) : (
        <ErrorBox error={state} />
      )}
      <Link to="/" className="text-stone-950 underline decoration-stone-300 underline-offset-4 hover:decoration-stone-950">
        {t('nav.events')}
      </Link>
    </AuthCard>
  )
}

export function ForgotPasswordPage() {
  const { t } = useI18n()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const { error, busy, run } = useSubmit()

  return (
    <AuthCard title={t('auth.forgotTitle')}>
      {sent ? (
        <>
          <Notice tone="success">{t('auth.linkSent')}</Notice>
          {import.meta.env.DEV && <Notice>{t('auth.devMailpit')}</Notice>}
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              await api.requestPasswordReset(email)
              setSent(true)
            })
          }}
          className="space-y-3"
        >
          <p className="text-stone-600">{t('auth.forgotBody')}</p>
          <Field label={t('auth.email')} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error !== null && <ErrorBox error={error} />}
          <Button type="submit" className="w-full" disabled={busy}>
            {t('auth.sendLink')}
          </Button>
        </form>
      )}
    </AuthCard>
  )
}

// Target of the link in the password-reset email.
export function ResetPasswordPage() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  useEffect(() => {
    // Keep the single-use token out of the address bar and history.
    // Keep React Router's history state (key/idx); only drop the query.
    window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [])
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  const { error, busy, run } = useSubmit()

  return (
    <AuthCard title={t('auth.resetTitle')}>
      {done ? (
        <>
          <Notice tone="success">{t('auth.resetDone')}</Notice>
          <ButtonLink to="/login" className="w-full">
            {t('auth.toLogin')}
          </ButtonLink>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              await api.confirmPasswordReset(token, password)
              setDone(true)
            })
          }}
          className="space-y-3"
        >
          <Field
            label={t('auth.newPassword')}
            hint={t('auth.passwordHint')}
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error !== null && <ErrorBox error={error} />}
          <Button type="submit" className="w-full" disabled={busy}>
            {t('auth.resetSubmit')}
          </Button>
        </form>
      )}
    </AuthCard>
  )
}
