import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router'

import { useI18n } from '../i18n/context'

export function Spinner() {
  const { t } = useI18n()
  return (
    <p className="flex animate-appear items-center justify-center gap-2.5 py-16 text-sm text-stone-500" role="status">
      <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-stone-200 border-t-stone-900 motion-reduce:animate-none" />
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
    <div role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-rose-900 ring-1 ring-rose-200 ring-inset">
      {errorText(error)}
      {onRetry && (
        <button type="button" onClick={onRetry} className="ml-3 font-medium underline underline-offset-4">
          {t('common.retry')}
        </button>
      )}
    </div>
  )
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'success' | 'warning'; children: ReactNode }) {
  const styles = {
    info: 'bg-stone-100 text-stone-700 ring-stone-200',
    success: 'bg-emerald-50 text-emerald-900 ring-emerald-200',
    warning: 'bg-amber-50 text-amber-900 ring-amber-200',
  }[tone]
  return <div className={`rounded-2xl px-4 py-3 text-sm ring-1 ring-inset ${styles}`}>{children}</div>
}

type Variant = 'primary' | 'secondary' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-stone-950 text-white hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-400',
  secondary: 'bg-white text-stone-900 shadow-xs ring-1 ring-stone-200 ring-inset hover:bg-stone-50 disabled:text-stone-400',
  danger: 'bg-white text-rose-700 ring-1 ring-rose-200 ring-inset hover:bg-rose-50 disabled:opacity-50',
}
// Pill buttons, as on ElevenLabs. Pressed buttons shrink a little so a tap always gets an answer.
const BASE =
  'inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-full px-5 font-medium transition-[color,background-color,box-shadow,scale] duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100'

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

/** Text inputs, selects and text areas share one look. */
export const INPUT =
  'w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 shadow-xs transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-stone-400 focus:border-stone-900 focus-visible:ring-4 focus-visible:ring-stone-900/10 focus-visible:outline-none disabled:bg-stone-50 disabled:text-stone-500'

export function Field({ label, hint, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-stone-700">{label}</span>
      <input {...input} className={`mt-1.5 ${INPUT}`} />
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.12)] ring-1 ring-stone-200/80 ${className}`}>
      {children}
    </div>
  )
}
