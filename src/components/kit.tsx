import { useEffect, useId, useRef, useState, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { NavLink } from 'react-router'

import type { OrderStatus } from '../api/client'
import { useI18n } from '../i18n/context'
import { Button, INPUT } from './ui'

// Building blocks for the organizer, support and admin screens.

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

const TONES: Record<Tone, string> = {
  neutral: 'bg-stone-100 text-stone-700 ring-stone-200',
  success: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-900 ring-amber-200',
  danger: 'bg-rose-50 text-rose-800 ring-rose-200',
  info: 'bg-sky-50 text-sky-800 ring-sky-200',
}

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-current opacity-70" />
      {children}
    </span>
  )
}

const ORDER_TONE: Record<OrderStatus, Tone> = {
  pending_payment: 'warning',
  confirmed: 'success',
  cancelled: 'neutral',
  expired: 'neutral',
  refunded: 'danger',
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useI18n()
  return <Badge tone={ORDER_TONE[status]}>{t(`orderStatus.${status}`)}</Badge>
}

export function Tabs({ items }: { items: { to: string; label: string; end?: boolean }[] }) {
  const { t } = useI18n()
  return (
    <nav className="-mx-4 flex gap-1 overflow-x-auto border-b border-stone-200 px-4 [scrollbar-width:none]" aria-label={t('common.sections')}>
      {items.map((i) => (
        <NavLink
          key={i.to}
          to={i.to}
          end={i.end}
          className={({ isActive }) =>
            `-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${isActive ? 'border-stone-950 text-stone-950' : 'border-transparent text-stone-500 hover:text-stone-900'}`
          }
        >
          {i.label}
        </NavLink>
      ))}
    </nav>
  )
}

export function Select({ label, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-stone-700">{label}</span>
      <select
        {...rest}
        className={`mt-1.5 ${INPUT}`}
      >
        {children}
      </select>
    </label>
  )
}

export function TextArea({ label, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-stone-700">{label}</span>
      <textarea
        {...rest}
        className={`mt-1.5 ${INPUT}`}
      />
    </label>
  )
}

export function Checkbox({
  label,
  checked,
  disabled,
  title,
  onChange,
}: {
  label: string
  checked: boolean
  disabled?: boolean
  title?: string
  onChange: (v: boolean) => void
}) {
  return (
    <label title={title} className="inline-flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-stone-950 disabled:opacity-50"
      />
      {label}
    </label>
  )
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="h-full rounded-2xl bg-white p-4 ring-1 ring-stone-200">
      <p className="truncate text-sm text-stone-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
      {sub && <p className="text-xs text-stone-500">{sub}</p>}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-stone-300 bg-white/60 p-8 text-center text-stone-500">{children}</p>
}

export function Pager({ total, offset, limit, onChange }: { total: number; offset: number; limit: number; onChange: (o: number) => void }) {
  const { t } = useI18n()
  if (total <= limit) return null
  return (
    <div className="flex items-center justify-end gap-3 text-sm">
      <span className="text-stone-500 tabular-nums">
        {offset + 1}–{Math.min(offset + limit, total)} / {total}
      </span>
      <Button variant="secondary" className="min-h-9 px-3" aria-label={t('common.prevPage')} disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
        ←
      </Button>
      <Button variant="secondary" className="min-h-9 px-3" aria-label={t('common.nextPage')} disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>
        →
      </Button>
    </div>
  )
}

/** Controlled modal that asks for a reason (or plain confirmation) before running `onConfirm`. */
export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  reasonLabel,
  reasonRequired = false,
  variant = 'danger',
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  reasonLabel?: string
  reasonRequired?: boolean
  variant?: 'primary' | 'secondary' | 'danger'
  onConfirm: (reason: string) => Promise<void>
}) {
  const { t, errorText } = useI18n()
  const titleId = useId()
  const ref = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // A failed attempt's message must not greet the next opening.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setError(null)
  }

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await onConfirm(reason.trim())
      setReason('')
      onClose()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => busy && e.preventDefault()}
      onClose={onClose}
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-3xl p-0 shadow-2xl backdrop:bg-stone-950/40"
    >
      <div className="space-y-4 p-6">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        {description && <p className="text-sm text-stone-600">{description}</p>}
        {reasonLabel && (
          <TextArea label={reasonLabel} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        )}
        {error && (
          <p role="alert" className="text-sm text-rose-700">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={variant === 'danger' ? 'danger' : 'primary'}
            disabled={busy || (reasonRequired && reason.trim().length < 3)}
            onClick={confirm}
          >
            {t('common.confirm')}
          </Button>
        </div>
      </div>
    </dialog>
  )
}

/**
 * A button that opens a ConfirmDialog before running the action, e.g.
 * cancelling an event or suspending a user.
 */
export function ConfirmAction({
  label,
  variant = 'danger',
  ...dialog
}: {
  label: string
  title: string
  description?: string
  reasonLabel?: string
  reasonRequired?: boolean
  variant?: 'primary' | 'secondary' | 'danger'
  onConfirm: (reason: string) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <ConfirmDialog {...dialog} variant={variant} open={open} onClose={() => setOpen(false)} />
    </>
  )
}
