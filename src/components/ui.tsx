import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router'

import { useI18n } from '../i18n/context'

export function Spinner() {
  const { t } = useI18n()
  return (
    <p className="py-16 text-center text-slate-500" role="status">
      {t('common.loading')}
    </p>
  )
}

export function PageTitle({ title }: { title: string }) {
  return <title>{`${title} · BiletFlow`}</title>
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t, errorText } = useI18n()
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
      {errorText(error)}
      {onRetry && (
        <button type="button" onClick={onRetry} className="ml-3 font-semibold underline">
          {t('common.retry')}
        </button>
      )}
    </div>
  )
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'success' | 'warning'; children: ReactNode }) {
  const styles = {
    info: 'border-sky-200 bg-sky-50 text-sky-900',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    warning: 'border-amber-300 bg-amber-50 text-amber-900',
  }[tone]
  return <div className={`rounded-xl border p-4 ${styles}`}>{children}</div>
}

type Variant = 'primary' | 'secondary' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-indigo-300',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:text-slate-400',
  danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50 disabled:opacity-50',
}
// Pressed buttons shrink a little so a tap always gets an answer.
const BASE =
  'inline-flex min-h-12 items-center justify-center rounded-xl px-5 font-semibold transition-[color,background-color,border-color,scale] duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100'

export function Button({
  children,
  variant = 'primary',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button type="button" {...rest} className={`${BASE} ${VARIANTS[variant]} ${className}`}>
      {children}
    </button>
  )
}

/** A link styled as a button (a <button> inside an <a> is invalid HTML). */
export function ButtonLink({
  to,
  children,
  variant = 'primary',
  className = '',
}: {
  to: string
  children: ReactNode
  variant?: Variant
  className?: string
}) {
  return (
    <Link to={to} className={`${BASE} ${VARIANTS[variant]} ${className}`}>
      {children}
    </Link>
  )
}

export function Field({ label, hint, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="text-sm text-slate-600">{label}</span>
      <input
        {...input}
        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
      />
      {hint && <span className="text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>{children}</div>
}
