import { useState } from 'react'

import { api, type Analytics } from '../../api/client'
import { Select, Stat } from '../../components/kit'
import { ErrorBox, Field, Spinner } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import { useManagedEvent } from './eventContext'

// Basic organizer analytics (SRS 4.15), all computed by the backend from
// BiletFlow orders, tickets, campaigns and check-ins.
export function AnalyticsTab() {
  const { t, money } = useI18n()
  const { event } = useManagedEvent()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [typeId, setTypeId] = useState('')
  const { data, error, reload } = useLoad(
    () => api.analytics(event.id, { date_from: from || undefined, date_to: to || undefined, ticket_type_id: typeId || undefined }),
    JSON.stringify([event.id, from, to, typeId]),
  )

  return (
    <div className="space-y-6">
      {/* Filters in one row above the charts. */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('org.dateFrom')} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Field label={t('org.dateTo')} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <Select label={t('org.tab.tickets')} value={typeId} onChange={(e) => setTypeId(e.target.value)}>
          <option value="">{t('org.all')}</option>
          {event.ticket_types.map((tt) => (
            <option key={tt.id} value={tt.id}>
              {tt.name}
            </option>
          ))}
        </Select>
      </div>

      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={t('org.capacity')} value={data.capacity} />
            <Stat label={t('org.tt.sold')} value={data.tickets_sold} />
            <Stat label={t('org.remaining')} value={data.tickets_remaining} />
            <Stat label={t('org.percentSold')} value={`${Math.round(data.percentage_sold)}%`} />
          </div>

          {/* Net = gross − discounts − refunds; payout = net − processing fees. */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label={t('org.revenue.gross')} value={money(data.revenue.gross_sales, data.revenue.currency)} />
            <Stat label={t('event.discount')} value={money(data.revenue.discounts, data.revenue.currency)} />
            <Stat label={t('org.revenue.refunds')} value={money(data.revenue.refunds, data.revenue.currency)} />
            <Stat label={t('org.revenue.net')} value={money(data.revenue.net_revenue, data.revenue.currency)} />
            <Stat label={t('org.revenue.fees')} value={money(data.revenue.processing_fees, data.revenue.currency)} />
            <Stat
              label={t('org.revenue.payout')}
              value={money(data.revenue.estimated_payout, data.revenue.currency)}
              sub={t('org.revenue.demo')}
            />
          </div>

          <section className="space-y-2 rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="font-semibold">{t('org.salesOverTime')}</h2>
            <SalesChart points={data.sales_over_time} />
          </section>

          <section className="space-y-2">
            <h2 className="font-semibold">{t('org.byTicketType')}</h2>
            <Table
              head={[t('org.tt.name'), t('org.tt.quantity'), t('org.tt.sold'), t('org.checkedIn'), t('org.revenue.gross')]}
              rows={data.by_ticket_type.map((r) => [r.name, r.quantity, r.sold, r.checked_in, money(r.revenue)])}
            />
          </section>

          {data.campaigns.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-semibold">{t('org.tab.campaigns')}</h2>
              <Table
                head={[t('org.promo.name'), t('event.promo'), t('org.promo.redemptions'), t('org.tt.sold'), t('org.revenue.net')]}
                rows={data.campaigns.map((c) => [c.name, c.code, c.redemptions, c.tickets_sold, money(c.net_revenue)])}
              />
            </section>
          )}

          <section className="space-y-2">
            <h2 className="font-semibold">{t('org.attendance')}</h2>
            <div className="grid grid-cols-3 gap-3">
              <Stat label={t('org.checkedIn')} value={data.attendance.checked_in} />
              <Stat label={t('org.absent')} value={data.attendance.absent} />
              <Stat label={t('org.checkInRate')} value={`${Math.round(data.attendance.check_in_percentage)}%`} />
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-stone-50 text-left text-stone-500">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={`px-4 py-2 font-medium ${i > 0 ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={`px-4 py-2 ${j > 0 ? 'text-right tabular-nums' : ''}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const H = 180 // plot height, px
const GAP = 2 // surface gap between adjacent bars

// Tickets per day: one series in one hue (no legend; the heading names it),
// rounded data ends on a shared baseline, a hover tooltip per bar and the same
// numbers in a table for screen readers and exact reading.
function SalesChart({ points }: { points: Analytics['sales_over_time'] }) {
  const { t, locale } = useI18n()
  const [hover, setHover] = useState<number | null>(null)
  if (points.length === 0) return <p className="text-sm text-stone-500">{t('org.noSales')}</p>

  const max = Math.max(1, ...points.map((p) => p.tickets))
  const day = (d: string) =>
    new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : `${locale}-KZ`, { day: 'numeric', month: 'short' }).format(new Date(`${d}T00:00:00`))

  return (
    <div className="space-y-2">
      {/* Bars keep a sensible width when there are only a few days. */}
      <div className="flex items-end justify-center border-b border-stone-300" style={{ height: H, gap: GAP }} role="img" aria-label={t('org.salesOverTime')}>
        {points.map((p, i) => (
          <div
            key={p.date}
            className="relative flex h-full max-w-12 flex-1 cursor-default items-end"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <div
              className={`w-full rounded-t-[4px] ${hover === i ? 'bg-stone-950' : 'bg-stone-950'}`}
              style={{ height: `${(p.tickets / max) * 100}%`, minHeight: p.tickets > 0 ? 2 : 0 }}
            />
            {hover === i && (
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-stone-900 px-3 py-2 text-xs text-white shadow">
                <p className="font-semibold">{day(p.date)}</p>
                <p>
                  {t('org.tt.sold')}: {p.tickets} · {t('org.tab.orders')}: {p.orders}
                </p>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-stone-500">
        <span>{day(points[0].date)}</span>
        <span>
          {t('org.peak')}: {max}
        </span>
        <span>{day(points[points.length - 1].date)}</span>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-stone-950">{t('org.showTable')}</summary>
        <Table head={[t('org.date'), t('org.tab.orders'), t('org.tt.sold')]} rows={points.map((p) => [day(p.date), p.orders, p.tickets])} />
      </details>
    </div>
  )
}
