import { useEffect, useState } from 'react'
import { useParams } from 'react-router'

import { api, downloadBlob, type Order, type SimulatedOutcome } from '../api/client'
import { DownloadIcon } from '../components/icons'
import { Button, ButtonLink, Card, ErrorBox, Notice, PageTitle, Spinner } from '../components/ui'
import { useLoad } from '../hooks/useLoad'
import { useI18n } from '../i18n/context'
import { meshBackground } from '../lib/palettes'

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
  // Set when payment succeeds on this page: the new tickets then print out once.
  const [justPaid, setJustPaid] = useState(false)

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
        <p className="font-mono text-xs text-stone-500">{t('order.number', { id: order.id.slice(0, 8) })}</p>
        <PageTitle title={heading} />
        <h1 key={heading} className="animate-rise text-4xl font-semibold tracking-[-0.03em]">
          {heading}
        </h1>
        {confirmed && <p className="text-stone-700">{t('order.showQr', { email: order.buyer_email })}</p>}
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
          <p className="text-sm text-stone-500">
            {t('pay.paid', { amount: money(order.payment.amount, order.payment.currency), reference: order.payment.reference })}
          </p>
        )}
      </div>

      {status === 'pending_payment' && (
        <PaymentPanel order={order} busy={busy} onPay={(outcome) =>
            run(async () => {
              const next = await api.payOrder(order.id, outcome)
              setData(next)
              if (next.status === 'confirmed') setJustPaid(true)
            })
          } />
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
            <DownloadIcon /> {t('order.downloadPdf')}
          </Button>
          {canCancel && (
            <Button variant="danger" onClick={() => cancel(t('order.cancelConfirm'))} disabled={busy}>
              {t('order.cancel')}
            </Button>
          )}
        </div>
      )}
      {confirmed && paid && <p className="text-sm text-stone-500">{t('pay.refundHint')}</p>}

      <ul className="grid gap-6 md:grid-cols-2">
        {order.tickets.map((ticket, i) => (
          <TicketCard key={ticket.id} ticket={ticket} order={order} delay={justPaid ? 150 + i * 120 : null} />
        ))}
      </ul>
    </section>
  )
}

function OrderLines({ order }: { order: Order }) {
  const { t, money } = useI18n()
  if (order.total === 0) return null
  return (
    <dl className="space-y-1.5 rounded-2xl bg-white p-4 text-sm ring-1 ring-stone-200">
      {order.items.map((i) => (
        <div key={i.ticket_type_id} className="flex justify-between gap-4">
          <dt className="text-stone-600">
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
      <div className="flex justify-between gap-4 border-t border-dashed border-stone-200 pt-2 text-base font-semibold">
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
  const held = order.expires_at ? Math.max(1, (Date.parse(order.expires_at) - Date.parse(order.created_at)) / 1000) : 1
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`

  return (
    <Card className="space-y-4 rounded-3xl sm:p-6">
      <p aria-hidden className={`text-5xl font-semibold tracking-tight tabular-nums ${left < 60 ? 'text-rose-600' : ''}`}>
        {clock}
      </p>
      {/* Time left as a bar draining at a constant rate: progress is linear, never eased. */}
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-stone-100">
        <div
          className={`h-full origin-left rounded-full transition-[scale,background-color] duration-1000 ease-linear ${left < 60 ? 'bg-rose-500' : 'bg-stone-950'}`}
          style={{ scale: `${Math.min(1, left / held)} 1` }}
        />
      </div>
      <p className="text-stone-700" aria-live="polite">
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

function TicketCard({ ticket, order, delay }: { ticket: Order['tickets'][number]; order: Order; delay: number | null }) {
  const { t, dateTime, time } = useI18n()
  const { event } = order
  const status = {
    valid: { text: t('ticket.valid'), cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
    checked_in: {
      text: t('ticket.checked_in', { time: ticket.checked_in_at ? time(ticket.checked_in_at, event.timezone) : '' }),
      cls: 'bg-stone-100 text-stone-700 ring-stone-200',
    },
    cancelled: { text: t('ticket.cancelled'), cls: 'bg-rose-50 text-rose-800 ring-rose-200' },
    refunded: { text: t('ticket.refunded'), cls: 'bg-rose-50 text-rose-800 ring-rose-200' },
  }[ticket.status]

  return (
    // A ticket stub: coloured header, tear line with notches, then the QR code and details.
    <li
      className={`flex flex-col [filter:drop-shadow(0_0_0.75px_rgb(0_0_0/0.25))_drop-shadow(0_12px_24px_rgb(0_0_0/0.08))] ${delay !== null ? 'animate-print' : ''}`}
      style={delay !== null ? { animationDelay: `${delay}ms` } : undefined}
    >
      <div className="relative overflow-hidden rounded-t-3xl px-5 pb-5 pt-4 text-white grain notch-b" style={{ background: meshBackground(event.category) }}>
        <p className="relative text-xs font-semibold uppercase tracking-wider opacity-80">BiletFlow · {ticket.ticket_type_name}</p>
        <p className="relative mt-1 text-xl font-semibold tracking-tight [text-shadow:0_1px_12px_rgb(0_0_0/0.25)]">{event.title}</p>
      </div>
      <div className="relative flex flex-col items-center gap-4 rounded-b-3xl bg-white p-5 notch-t sm:flex-row sm:items-start">
        <span aria-hidden className="absolute inset-x-5 top-0 border-t-2 border-dashed border-stone-200" />
        {ticket.status === 'cancelled' || ticket.status === 'refunded' ? (
          <div className="flex size-[180px] shrink-0 items-center justify-center rounded-lg bg-stone-100 text-4xl text-stone-400">
            ✕
          </div>
        ) : (
          <TicketQr ticketId={ticket.id} dim={ticket.status === 'checked_in'} />
        )}
        <dl className="w-full space-y-2 text-sm">
          <div>
            <dt className="text-stone-500">{dateTime(event.starts_at, event.timezone)}</dt>
            <dd className="font-medium">
              {event.venue_name}, {event.venue_city}
            </dd>
          </div>
          <div>
            <dt className="text-stone-500">{t('ticket.attendee')}</dt>
            <dd className="font-medium">{ticket.attendee_name}</dd>
          </div>
          <div>
            <dt className="text-stone-500">{ticket.ticket_type_name}</dt>
            <dd className="font-mono text-xs break-all text-stone-600">{ticket.id}</dd>
          </div>
          <dd>
            <span className={`inline-block rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${status.cls}`}>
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

  if (failed) return <div className="size-[180px] shrink-0 rounded-lg bg-stone-100" aria-hidden />
  if (!url) return <div className="size-[180px] shrink-0 animate-pulse rounded-lg bg-stone-100" aria-hidden />
  return <img src={url} alt={`QR ${ticketId}`} width={180} height={180} className={`size-[180px] shrink-0 ${dim ? 'opacity-30' : ''}`} />
}
