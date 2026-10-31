import { useState } from 'react'

import { api, downloadBlob, type Order } from '../../api/client'
import { Badge, ConfirmAction, Empty, Pager, Select, type Tone } from '../../components/kit'
import { Button, ErrorBox, Spinner } from '../../components/ui'
import { useDebounced } from '../../hooks/useDebounced'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import { useManagedEvent } from './eventContext'

const LIMIT = 50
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
      downloadBlob(await api.attendeesCsvBlob(event.id), `attendees-${event.id.slice(0, 8)}.csv`)
    } catch (e) {
      setCsvError(e)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_180px_200px_auto] sm:items-end">
        <label className="block">
          <span className="text-sm text-slate-600">{t('org.search')}</span>
          <input
            type="search"
            onChange={(e) => {
              setQ(e.target.value)
              setOffset(0)
            }}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 focus:border-indigo-500 focus:outline-none"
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
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">{t('ticket.attendee')}</th>
                  <th className="px-4 py-2 font-medium">{t('org.tab.tickets')}</th>
                  <th className="px-4 py-2 font-medium">{t('org.status')}</th>
                  <th className="px-4 py-2 font-medium">{t('org.issued')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((tk) => (
                  <tr key={tk.id}>
                    <td className="px-4 py-2">
                      <p className="font-medium">{tk.attendee_name}</p>
                      <p className="text-xs text-slate-500">{tk.attendee_email}</p>
                    </td>
                    <td className="px-4 py-2">{tk.ticket_type_name}</td>
                    <td className="px-4 py-2">
                      <Badge tone={TICKET_TONE[tk.status]}>{t(`ticketStatus.${tk.status}`)}</Badge>
                    </td>
                    <td className="px-4 py-2 text-slate-500">{dateTime(tk.issued_at, event.timezone)}</td>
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
    if (data) setData({ ...data, items: data.items.map((x) => (x.id === o.id ? o : x)) })
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_200px] sm:items-end">
        <label className="block">
          <span className="text-sm text-slate-600">{t('org.search')}</span>
          <input
            type="search"
            onChange={(e) => {
              setQ(e.target.value)
              setOffset(0)
            }}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 focus:border-indigo-500 focus:outline-none"
          />
        </label>
        <Select label={t('org.status')} value={status} onChange={(e) => (setStatus(e.target.value), setOffset(0))}>
          <option value="">{t('org.all')}</option>
          <option value="confirmed">{t('order.confirmed')}</option>
          <option value="cancelled">{t('order.cancelledLabel')}</option>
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
              <li key={o.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {o.buyer_name} <span className="font-normal text-slate-500">· {o.buyer_email}</span>
                    </p>
                    <p className="text-sm text-slate-600">
                      {o.items.map((i) => `${i.ticket_type_name} × ${i.quantity}`).join(', ')}
                      {o.promo_code && ` · ${t('event.promo')}: ${o.promo_code}`}
                      {o.total > 0 && ` · ${money(o.total, o.currency)}`}
                    </p>
                    <p className="text-xs text-slate-500">
                      {t('order.number', { id: o.id.slice(0, 8) })} · {dateTime(o.created_at, event.timezone)}
                    </p>
                    {o.cancel_reason && <p className="text-xs text-red-700">{o.cancel_reason}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={o.status === 'confirmed' ? 'success' : 'neutral'}>
                      {o.status === 'confirmed' ? t('order.confirmed') : t('order.cancelledLabel')}
                    </Badge>
                    {o.status === 'confirmed' && (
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
                    )}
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
