import { useEffect, useState } from 'react'
import { useParams } from 'react-router'

import { api, downloadBlob, type Order } from '../api/client'
import { Button, ButtonLink, ErrorBox, Notice, Spinner } from '../components/ui'
import { useLoad } from '../hooks/useLoad'
import { useI18n } from '../i18n/context'

// Refresh so a ticket flips to "checked in" while the attendee is at the door.
const POLL_MS = 5000

export function OrderPage() {
  const { orderId = '' } = useParams()
  const { t, money } = useI18n()
  const { data: order, error, reload, setData } = useLoad(() => api.myOrder(orderId), orderId, POLL_MS)
  const [actionError, setActionError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  if (error && !order) return <ErrorBox error={error} onRetry={reload} />
  if (!order) return <Spinner />

  const confirmed = order.status === 'confirmed'
  const canCancel = confirmed && order.event.phase === 'upcoming'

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

  const cancel = () => {
    if (!window.confirm(t('order.cancelConfirm'))) return
    run(async () => setData(await api.cancelOrder(order.id)))
  }

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-sm text-slate-500">{t('order.number', { id: order.id.slice(0, 8) })}</p>
        <h1 className="text-3xl font-bold">{confirmed ? t('order.youAreGoing') : order.event.title}</h1>
        {confirmed ? (
          <p className="mt-2 text-slate-700">{t('order.showQr', { email: order.buyer_email })}</p>
        ) : (
          <Notice tone="warning">{t('order.cancelledBody')}</Notice>
        )}
        {order.total > 0 && (
          <p className="mt-1 text-sm text-slate-500">
            {t('event.total')}: {money(order.total, order.currency)}
          </p>
        )}
      </div>

      {actionError !== null && <ErrorBox error={actionError} />}
      <div className="flex flex-wrap gap-3">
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
            <Button variant="danger" onClick={cancel} disabled={busy}>
              {t('order.cancel')}
            </Button>
          )}
        </div>
      )}

      <ul className="grid gap-5 md:grid-cols-2">
        {order.tickets.map((ticket) => (
          <TicketCard key={ticket.id} ticket={ticket} order={order} />
        ))}
      </ul>
    </section>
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
