import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import {
  api,
  downloadBlob,
  type AdminPaidSales,
  type PaidSalesStatus,
  type PaymentKind,
  type PaymentStatus,
  type PlatformSettings,
} from '../../api/client'
import { Badge, ConfirmAction, Empty, Pager, Select, type Tone } from '../../components/kit'
import { Button, Card, ErrorBox, Field, Notice, Spinner } from '../../components/ui'
import { useDebounced } from '../../hooks/useDebounced'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import { SearchBox } from './AdminPages'

// Platform admin screens for simulated payments (SRS 4.12): fee settings,
// paid sales activation records, payment monitoring and refunds.

const LIMIT = 25
const TZ = 'Asia/Almaty'
const PAID_TONE: Record<PaidSalesStatus, Tone> = { not_activated: 'neutral', active: 'success', suspended: 'danger' }
const PAYMENT_TONE: Record<PaymentStatus, Tone> = { succeeded: 'success', failed: 'danger' }

export function AdminSettingsPage() {
  const { data, error, reload } = useLoad(() => api.adminSettings(), 'settings')
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <Spinner />
  return <SettingsForm initial={data} />
}

function SettingsForm({ initial }: { initial: PlatformSettings }) {
  const { t, dateTime } = useI18n()
  const [settings, setSettings] = useState(initial)
  // The processing fee is stored in basis points and edited as a percentage.
  const [form, setForm] = useState({
    activation_fee: String(initial.activation_fee),
    processing_fee: String(initial.processing_fee_bps / 100),
  })
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      setSettings(
        await api.saveAdminSettings({
          activation_fee: Number(form.activation_fee),
          processing_fee_bps: Math.round(Number(form.processing_fee) * 100),
        }),
      )
      setSaved(true)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="max-w-xl">
      <form onSubmit={submit} className="space-y-4">
        <Field
          label={t('admin.activationFee')}
          type="number"
          min={0}
          max={10_000_000}
          step={1}
          required
          value={form.activation_fee}
          onChange={(e) => setForm({ ...form, activation_fee: e.target.value })}
        />
        <Field
          label={t('admin.processingFee')}
          type="number"
          min={0}
          max={20}
          step={0.01}
          required
          value={form.processing_fee}
          onChange={(e) => setForm({ ...form, processing_fee: e.target.value })}
        />
        <p className="text-sm text-slate-500">{t('admin.settingsHint')}</p>
        {settings.updated_at && (
          <p className="text-xs text-slate-500">{t('admin.updatedAt', { date: dateTime(settings.updated_at, TZ) })}</p>
        )}
        {error !== null && <ErrorBox error={error} />}
        {saved && <Notice tone="success">{t('common.saved')}</Notice>}
        <Button type="submit" disabled={busy}>
          {t('common.save')}
        </Button>
      </form>
    </Card>
  )
}

export function AdminPaidSalesPage() {
  const { t, money, dateTime } = useI18n()
  const [status, setStatus] = useState<PaidSalesStatus | ''>('')
  const [offset, setOffset] = useState(0)
  const { data, error, reload, setData } = useLoad(
    () => api.adminActivations({ status: status || undefined, limit: LIMIT, offset }),
    JSON.stringify([status, offset]),
  )
  const [actionError, setActionError] = useState<unknown>(null)

  const replace = (a: AdminPaidSales, update: Partial<AdminPaidSales>) => {
    if (data) setData({ ...data, items: data.items.map((x) => (x.event_id === a.event_id ? { ...x, ...update } : x)) })
  }

  const resume = async (a: AdminPaidSales) => {
    setActionError(null)
    try {
      replace(a, await api.resumePaidSales(a.event_id))
    } catch (e) {
      setActionError(e)
    }
  }

  return (
    <div className="space-y-4">
      <div className="w-56">
        <Select label={t('org.status')} value={status} onChange={(e) => (setStatus(e.target.value as PaidSalesStatus | ''), setOffset(0))}>
          <option value="">{t('org.all')}</option>
          {(['active', 'suspended', 'not_activated'] as const).map((s) => (
            <option key={s} value={s}>
              {t(`paidStatus.${s}`)}
            </option>
          ))}
        </Select>
      </div>
      {actionError !== null && <ErrorBox error={actionError} />}
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('admin.noResults')}</Empty>
      ) : (
        <>
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {data.items.map((a) => (
              <li key={a.event_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    <Link to={`/events/${a.event_id}`} className="hover:underline">
                      {a.event_title}
                    </Link>{' '}
                    <Badge tone={PAID_TONE[a.status]}>{t(`paidStatus.${a.status}`)}</Badge>
                  </p>
                  <p className="text-sm text-slate-500">
                    {a.organizer_email} · {t('admin.fee')}: {money(a.fee_amount, a.currency)}
                    {a.fee_payment && ` · ${a.fee_payment.reference}`}
                    {a.activated_at && ` · ${dateTime(a.activated_at, TZ)}`}
                  </p>
                  {a.suspended_reason && <p className="text-xs text-red-700">{a.suspended_reason}</p>}
                </div>
                {a.status === 'active' && (
                  <ConfirmAction
                    label={t('admin.suspendPaidSales')}
                    title={t('admin.suspendPaidSalesTitle', { name: a.event_title })}
                    description={t('admin.suspendPaidSalesBody')}
                    reasonLabel={t('org.reason')}
                    reasonRequired
                    onConfirm={async (reason) => replace(a, await api.suspendPaidSales(a.event_id, reason))}
                  />
                )}
                {a.status === 'suspended' && (
                  <Button variant="secondary" className="min-h-9 px-3" onClick={() => resume(a)}>
                    {t('admin.resume')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </div>
  )
}

export function AdminPaymentsPage() {
  const { t, money, dateTime } = useI18n()
  const [q, setQ] = useDebounced('')
  const [status, setStatus] = useState<PaymentStatus | ''>('')
  const [kind, setKind] = useState<PaymentKind | ''>('')
  const [offset, setOffset] = useState(0)
  const [exportError, setExportError] = useState<unknown>(null)
  const { data, error, reload } = useLoad(
    () => api.adminPayments({ q: q || undefined, status: status || undefined, kind: kind || undefined, limit: LIMIT, offset }),
    JSON.stringify([q, status, kind, offset]),
  )

  const exportCsv = async () => {
    setExportError(null)
    try {
      await downloadBlob(await api.adminExportBlob('payments'), 'biletflow-payments.csv')
    } catch (e) {
      setExportError(e)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_180px_200px_auto] sm:items-end">
        <SearchBox onChange={(v) => (setQ(v), setOffset(0))} />
        <Select label={t('org.status')} value={status} onChange={(e) => (setStatus(e.target.value as PaymentStatus | ''), setOffset(0))}>
          <option value="">{t('org.all')}</option>
          {(['succeeded', 'failed'] as const).map((s) => (
            <option key={s} value={s}>
              {t(`paymentStatus.${s}`)}
            </option>
          ))}
        </Select>
        <Select label={t('admin.kind')} value={kind} onChange={(e) => (setKind(e.target.value as PaymentKind | ''), setOffset(0))}>
          <option value="">{t('org.all')}</option>
          {(['order', 'activation_fee'] as const).map((k) => (
            <option key={k} value={k}>
              {t(`paymentKind.${k}`)}
            </option>
          ))}
        </Select>
        <Button variant="secondary" onClick={exportCsv}>
          ⬇ CSV
        </Button>
      </div>
      <Notice>{t('pay.demo')}</Notice>
      {exportError !== null && <ErrorBox error={exportError} />}
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('admin.noResults')}</Empty>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">{t('org.date')}</th>
                  <th className="px-4 py-2 font-medium">{t('admin.kind')}</th>
                  <th className="px-4 py-2 font-medium">{t('support.event')}</th>
                  <th className="px-4 py-2 font-medium">{t('org.status')}</th>
                  <th className="px-4 py-2 text-right font-medium">{t('admin.amount')}</th>
                  <th className="px-4 py-2 text-right font-medium">{t('admin.fee')}</th>
                  <th className="px-4 py-2 font-medium">{t('admin.reference')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap px-4 py-2 text-slate-500">{dateTime(p.created_at, TZ)}</td>
                    <td className="px-4 py-2">{t(`paymentKind.${p.kind}`)}</td>
                    <td className="px-4 py-2">
                      <p>{p.event_title}</p>
                      <p className="text-xs text-slate-500">{p.payer_email}</p>
                    </td>
                    <td className="px-4 py-2">
                      <Badge tone={PAYMENT_TONE[p.status]}>{t(`paymentStatus.${p.status}`)}</Badge>
                      {p.failure_reason && <p className="text-xs text-red-700">{p.failure_reason}</p>}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(p.amount, p.currency)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(p.processing_fee, p.currency)}</td>
                    <td className="px-4 py-2 font-mono text-xs">{p.reference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </div>
  )
}

export function AdminRefundsPage() {
  const { t, money, dateTime } = useI18n()
  const [offset, setOffset] = useState(0)
  const { data, error, reload } = useLoad(() => api.adminRefunds({ limit: LIMIT, offset }), String(offset))

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <Spinner />
  if (data.items.length === 0) return <Empty>{t('admin.noResults')}</Empty>
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {data.items.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                <Link to={`/events/${r.event_id}`} className="hover:underline">
                  {r.event_title}
                </Link>{' '}
                · {t('order.number', { id: r.order_id.slice(0, 8) })}
              </p>
              <p className="text-sm text-slate-500">
                {dateTime(r.created_at, TZ)} · {t('admin.refundedBy', { email: r.refunded_by })} · <span className="font-mono text-xs">{r.reference}</span>
              </p>
              {r.reason && <p className="text-xs text-slate-600">{r.reason}</p>}
            </div>
            <span className="font-semibold tabular-nums">{money(r.amount, r.currency)}</span>
          </li>
        ))}
      </ul>
      <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
    </div>
  )
}
