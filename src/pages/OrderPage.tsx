import { useEffect, useState } from 'react'
import { useParams } from 'react-router'

import { api, downloadBlob, type Order, type SimulatedOutcome } from '../api/client'
import { Button, ButtonLink, Card, ErrorBox, Notice, PageTitle, Spinner } from '../components/ui'
import { useLoad } from '../hooks/useLoad'
import { useI18n } from '../i18n/context'

// Refresh so a ticket flips to "checked in" while the attendee is at the door.
const POLL_MS = 5000

export function OrderPage() {
  const { orderId = '' } = useParams()
  return <OrderView key={orderId} orderId={orderId} />
}

function OrderView({ orderId }: { orderId: string }) {
  const { t, money } = useI18n()
  // Poll only while the order can still change; stop on cancelled/expired/refunded.
  const [polling, setPolling] = useState(true)
  const { data: order, error, reload, setData } = useLoad(
    () => api.myOrder(orderId),
    orderId,
    polling ? POLL_MS : undefined,
  )
  const live = !order || order.status === 'pending_payment' || order.status === 'confirmed'
  if (live !== polling) setPolling(live)
  const [actionError, setActionError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  if (error && !order) return <ErrorBox error={error} onRetry={reload} />
  if (!order) return <Spinner />

  const { status } = order
  const confirmed = status === 'confirmed'
  const paid = order.total > 0
  // Free registrations are cancelled by the attendee; paid ones are refunded by the organizer.
  const canCancel = confirmed && !paid && order.event.phase === 'upcoming'

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setActionError(null)
    try {
      await fn()
    } catch (e) {
      setActionError(e)
    } finally {
      setBusy(false)
    }
  }

  const downloadPdf = () =>
    run(async () => downloadBlob(await api.orderPdfBlob(order.id), `biletflow-${order.id.slice(0, 8)}.pdf`))

  const cancel = (question: string) => {
    if (!window.confirm(question)) return
    run(async () => setData(await api.cancelOrder(order.id)))
  }

  const heading = confirmed ? t('order.youAreGoing') : status === 'pending_payment' ? t('pay.title') : order.event.title

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-slate-500">{t('order.number', { id: order.id.slice(0, 8) })}</p>
        <PageTitle title={heading} />
        <h1 className="text-3xl font-bold">{heading}</h1>
        {confirmed && <p className="text-slate-700">{t('order.showQr', { email: order.buyer_email })}</p>}
        {status === 'cancelled' && (
          <Notice tone="warning">{paid && !order.paid_at ? t('pay.abandonedBody') : t('order.cancelledBody')}</Notice>
        )}
        {status === 'expired' && <Notice tone="warning">{t('pay.expiredBody')}</Notice>}
        {status === 'refunded' && order.refund && (
          <Notice tone="warning">
            {t('pay.refundedBody', { amount: money(order.refund.amount, order.refund.currency), reference: order.refund.reference })}
          </Notice>
        )}
        <OrderLines order={order} />
        {confirmed && order.payment?.status === 'succeeded' && (
          <p className="text-sm text-slate-500">
            {t('pay.paid', { amount: money(order.payment.amount, order.payment.currency), reference: order.payment.reference })}
          </p>
        )}
      </div>

      {status === 'pending_payment' && (
        <PaymentPanel order={order} busy={busy} onPay={(outcome) => run(async () => setData(await api.payOrder(order.id, outcome)))} />
      )}

      {actionError !== null && <ErrorBox error={actionError} />}
      <div className="flex flex-wrap gap-3">
        {status === 'pending_payment' && (
          <Button variant="danger" onClick={() => cancel(t('pay.abandonConfirm'))} disabled={busy}>
            {t('pay.abandon')}
          </Button>
        )}
        {status === 'expired' && <ButtonLink to={`/events/${order.event.id}`}>{t('pay.backToEvent')}</ButtonLink>}
        <ButtonLink variant="secondary" to={`/support/new?event_id=${order.event.id}&order_id=${order.id}`}>
          {t('support.askAboutOrder')}
        </ButtonLink>
      </div>
      {confirmed && (
        <div className="flex flex-wrap gap-3">
          <Button onClick={downloadPdf} disabled={busy}>
            ⬇ {t('order.downloadPdf')}
          </Button>
          {canCancel && (
            <Button variant="danger" onClick={() => cancel(t('order.cancelConfirm'))} disabled={busy}>
              {t('order.cancel')}
            </Button>
          )}
        </div>
      )}
      {confirmed && paid && <p className="text-sm text-slate-500">{t('pay.refundHint')}</p>}

      <ul className="grid gap-5 md:grid-cols-2">
        {order.tickets.map((ticket) => (
          <TicketCard key={ticket.id} ticket={ticket} order={order} />
        ))}
      </ul>
    </section>
  )
}

function OrderLines({ order }: { order: Order }) {
  const { t, money } = useI18n()
  if (order.total === 0) return null
  return (
    <dl className="space-y-1 text-sm">
      {order.items.map((i) => (
        <div key={i.ticket_type_id} className="flex justify-between gap-4">
          <dt className="text-slate-600">
            {i.ticket_type_name} × {i.quantity}
          </dt>
          <dd className="tabular-nums">{money(i.line_total, order.currency)}</dd>
        </div>
      ))}
      {order.discount_total > 0 && (
        <div className="flex justify-between gap-4 text-emerald-700">
          <dt>{t('event.discount')}</dt>
          <dd className="tabular-nums">−{money(order.discount_total, order.currency)}</dd>
        </div>
      )}
      <div className="flex justify-between gap-4 font-bold">
        <dt>{t('event.total')}</dt>
        <dd className="tabular-nums">{money(order.total, order.currency)}</dd>
      </div>
    </dl>
  )
}

/** Seconds until `until`, ticking once a second. */
function useSecondsLeft(until: string | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return until ? Math.max(0, Math.ceil((Date.parse(until) - now) / 1000)) : 0
}

// Simulated checkout (SRS 4.6): the buyer picks the provider's answer. The
// tickets stay held until `expires_at`; after that the server reports the
// order as expired and the page's polling picks that up.
function PaymentPanel({ order, busy, onPay }: { order: Order; busy: boolean; onPay: (outcome: SimulatedOutcome) => void }) {
  const { t, money } = useI18n()
  const left = useSecondsLeft(order.expires_at)
  const amount = money(order.total, order.currency)

  return (
    <Card className="space-y-4">
      <p className="text-slate-700" aria-live="polite">
        {t('pay.holdFor', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` })}
      </p>
      <Notice>{t('pay.demo')}</Notice>
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy || left === 0} onClick={() => onPay('approve')}>
          {t('pay.approve', { amount })}
        </Button>
        <Button variant="secondary" disabled={busy || left === 0} onClick={() => onPay('decline')}>
          {t('pay.decline')}
        </Button>
      </div>
    </Card>
  )
}

function TicketCard({ ticket, order }: { ticket: Order['tickets'][number]; order: Order }) {
  const { t, dateTime, time } = useI18n()
  const { event } = order
  const status = {
    valid: { text: t('ticket.valid'), cls: 'bg-emerald-100 text-emerald-800' },
    checked_in: {
      text: t('ticket.checked_in', { time: ticket.checked_in_at ? time(ticket.checked_in_at, event.timezone) : '' }),
      cls: 'bg-slate-200 text-slate-800',
    },
    cancelled: { text: t('ticket.cancelled'), cls: 'bg-red-100 text-red-800' },
    refunded: { text: t('ticket.refunded'), cls: 'bg-red-100 text-red-800' },
  }[ticket.status]

  return (
    <li className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
      <div className="bg-indigo-700 px-5 py-3 text-white">
        <p className="text-xs font-semibold uppercase tracking-wide opacity-80">BiletFlow</p>
        <p className="text-lg font-bold">{event.title}</p>
      </div>
      <div className="flex flex-col items-center gap-4 p-5 sm:flex-row sm:items-start">
        {ticket.status === 'cancelled' || ticket.status === 'refunded' ? (
          <div className="flex size-[180px] shrink-0 items-center justify-center rounded-lg bg-slate-100 text-4xl text-slate-400">
            ✕
          </div>
        ) : (
          <TicketQr ticketId={ticket.id} dim={ticket.status === 'checked_in'} />
        )}
        <dl className="w-full space-y-2 text-sm">
          <div>
            <dt className="text-slate-500">{dateTime(event.starts_at, event.timezone)}</dt>
            <dd className="font-medium">
              {event.venue_name}, {event.venue_city}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">{t('ticket.attendee')}</dt>
            <dd className="font-medium">{ticket.attendee_name}</dd>
          </div>
          <div>
            <dt className="text-slate-500">{ticket.ticket_type_name}</dt>
            <dd className="font-mono text-xs break-all text-slate-600">{ticket.id}</dd>
          </div>
          <dd>
            <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${status.cls}`}>
              {status.text}
            </span>
          </dd>
        </dl>
      </div>
    </li>
  )
}

// The QR image is an authenticated endpoint, so it is fetched with the token
// and shown from a local object URL.
function TicketQr({ ticketId, dim }: { ticketId: string; dim: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let objectUrl: string | null = null
    let cancelled = false
    api.ticketQrBlob(ticketId).then(
      (blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      },
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [ticketId])

  if (failed) return <div className="size-[180px] shrink-0 rounded-lg bg-slate-100" aria-hidden />
  if (!url) return <div className="size-[180px] shrink-0 animate-pulse rounded-lg bg-slate-100" aria-hidden />
  return <img src={url} alt={`QR ${ticketId}`} width={180} height={180} className={`size-[180px] shrink-0 ${dim ? 'opacity-30' : ''}`} />
}
