import { useState } from 'react'

import { api, downloadBlob, type Order, type OrderStatus } from '../../api/client'
import { Badge, ConfirmAction, Empty, OrderStatusBadge, Pager, Select, type Tone } from '../../components/kit'
import { Button, ErrorBox, Spinner } from '../../components/ui'
import { useDebounced } from '../../hooks/useDebounced'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import { useManagedEvent } from './eventContext'

const LIMIT = 50
const ORDER_STATUSES: OrderStatus[] = ['pending_payment', 'confirmed', 'cancelled', 'expired', 'refunded']
const TICKET_TONE: Record<string, Tone> = { valid: 'success', checked_in: 'info', cancelled: 'danger', refunded: 'danger' }

export function AttendeesTab() {
  const { t, dateTime } = useI18n()
  const { event } = useManagedEvent()
  const [q, setQ] = useDebounced('')
  const [status, setStatus] = useState('')
  const [typeId, setTypeId] = useState('')
  const [offset, setOffset] = useState(0)
  const [csvError, setCsvError] = useState<unknown>(null)
  const { data, error, reload } = useLoad(
    () => api.attendees(event.id, { q, ticket_status: status, ticket_type_id: typeId, limit: LIMIT, offset }),
    JSON.stringify([event.id, q, status, typeId, offset]),
  )

  const exportCsv = async () => {
    setCsvError(null)
    try {
      await downloadBlob(await api.attendeesCsvBlob(event.id), `attendees-${event.id.slice(0, 8)}.csv`)
    } catch (e) {
      setCsvError(e)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_180px_200px_auto] sm:items-end">
        <label className="block">
          <span className="text-sm text-stone-600">{t('org.search')}</span>
          <input
            type="search"
            onChange={(e) => {
              setQ(e.target.value)
              setOffset(0)
            }}
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 focus:border-stone-900 focus-visible:ring-4 focus-visible:ring-stone-900/10 focus-visible:outline-none"
          />
        </label>
        <Select label={t('org.status')} value={status} onChange={(e) => (setStatus(e.target.value), setOffset(0))}>
          <option value="">{t('org.all')}</option>
          {(['valid', 'checked_in', 'cancelled', 'refunded'] as const).map((s) => (
            <option key={s} value={s}>
              {t(`ticketStatus.${s}`)}
            </option>
          ))}
        </Select>
        <Select label={t('org.tab.tickets')} value={typeId} onChange={(e) => (setTypeId(e.target.value), setOffset(0))}>
          <option value="">{t('org.all')}</option>
          {event.ticket_types.map((tt) => (
            <option key={tt.id} value={tt.id}>
              {tt.name}
            </option>
          ))}
        </Select>
        <Button variant="secondary" onClick={exportCsv}>
          ⬇ CSV
        </Button>
      </div>
      {csvError !== null && <ErrorBox error={csvError} />}

      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('org.noAttendees')}</Empty>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-stone-50 text-left text-stone-500">
                <tr>
                  <th className="px-4 py-2 font-medium">{t('ticket.attendee')}</th>
                  <th className="px-4 py-2 font-medium">{t('org.tab.tickets')}</th>
                  <th className="px-4 py-2 font-medium">{t('org.status')}</th>
                  <th className="px-4 py-2 font-medium">{t('org.issued')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.items.map((tk) => (
                  <tr key={tk.id}>
                    <td className="px-4 py-2">
                      <p className="font-medium">{tk.attendee_name}</p>
                      <p className="text-xs text-stone-500">{tk.attendee_email}</p>
                    </td>
                    <td className="px-4 py-2">{tk.ticket_type_name}</td>
                    <td className="px-4 py-2">
                      <Badge tone={TICKET_TONE[tk.status]}>{t(`ticketStatus.${tk.status}`)}</Badge>
                    </td>
                    <td className="px-4 py-2 text-stone-500">{dateTime(tk.issued_at, event.timezone)}</td>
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

export function OrdersTab() {
  const { t, dateTime, money } = useI18n()
  const { event, reload: reloadEvent } = useManagedEvent()
  const [q, setQ] = useDebounced('')
  const [status, setStatus] = useState('')
  const [offset, setOffset] = useState(0)
  const { data, error, reload, setData } = useLoad(
    () => api.eventOrders(event.id, { q, order_status: status, limit: LIMIT, offset }),
    JSON.stringify([event.id, q, status, offset]),
  )

  const replace = (o: Order) => {
    setData((d) => ({ ...d, items: d.items.map((x) => (x.id === o.id ? o : x)) }))
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_200px] sm:items-end">
        <label className="block">
          <span className="text-sm text-stone-600">{t('org.search')}</span>
          <input
            type="search"
            onChange={(e) => {
              setQ(e.target.value)
              setOffset(0)
            }}
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 focus:border-stone-900 focus-visible:ring-4 focus-visible:ring-stone-900/10 focus-visible:outline-none"
          />
        </label>
        <Select label={t('org.status')} value={status} onChange={(e) => (setStatus(e.target.value), setOffset(0))}>
          <option value="">{t('org.all')}</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`orderStatus.${s}`)}
            </option>
          ))}
        </Select>
      </div>

      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('org.noOrders')}</Empty>
      ) : (
        <>
          <ul className="space-y-3">
            {data.items.map((o) => (
              <li key={o.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {o.buyer_name} <span className="font-normal text-stone-500">· {o.buyer_email}</span>
                    </p>
                    <p className="text-sm text-stone-600">
                      {o.items.map((i) => `${i.ticket_type_name} × ${i.quantity}`).join(', ')}
                      {o.promo_code && ` · ${t('event.promo')}: ${o.promo_code}`}
                      {o.total > 0 && ` · ${money(o.total, o.currency)}`}
                    </p>
                    <p className="text-xs text-stone-500">
                      {t('order.number', { id: o.id.slice(0, 8) })} · {dateTime(o.created_at, event.timezone)}
                    </p>
                    {o.payment?.status === 'succeeded' && (
                      <p className="text-xs text-stone-500">
                        {t('pay.paid', { amount: money(o.payment.amount, o.payment.currency), reference: o.payment.reference })}
                      </p>
                    )}
                    {o.refund && (
                      <p className="text-xs text-rose-700">
                        {t('pay.refundedBody', { amount: money(o.refund.amount, o.refund.currency), reference: o.refund.reference })}
                      </p>
                    )}
                    {o.cancel_reason && <p className="text-xs text-rose-700">{o.cancel_reason}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <OrderStatusBadge status={o.status} />
                    {/* Paid orders are refunded (SRS 4.9); free ones are simply cancelled. */}
                    {o.status === 'confirmed' &&
                      (o.total > 0 ? (
                        <ConfirmAction
                          label={t('org.refund', { amount: money(o.total, o.currency) })}
                          title={t('org.refundTitle')}
                          description={t('org.refundBody')}
                          reasonLabel={`${t('org.reason')} (${t('common.optional')})`}
                          onConfirm={async (reason) => {
                            replace(await api.refundEventOrder(event.id, o.id, reason))
                            reloadEvent()
                          }}
                        />
                      ) : (
                        <ConfirmAction
                          label={t('order.cancel')}
                          title={t('order.cancel')}
                          description={t('org.cancelOrderBody')}
                          reasonLabel={t('org.reason')}
                          onConfirm={async (reason) => {
                            replace(await api.cancelEventOrder(event.id, o.id, reason))
                            reloadEvent()
                          }}
                        />
                      ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </div>
  )
}
