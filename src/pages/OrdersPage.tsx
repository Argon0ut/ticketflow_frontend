import { Link } from 'react-router'

import { api } from '../api/client'
import { Cover } from '../components/art'
import { OrderStatusBadge } from '../components/kit'
import { ButtonLink, ErrorBox, PageTitle, Spinner } from '../components/ui'
import { useLoad } from '../hooks/useLoad'
import { useI18n } from '../i18n/context'

export function OrdersPage() {
  const { t, dateTime, money } = useI18n()
  const { data, error, reload } = useLoad(() => api.myOrders({ limit: 100 }), 'orders')

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <Spinner />

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <PageTitle title={t('my.title')} />
      <h1 className="text-4xl font-semibold tracking-[-0.03em]">{t('my.title')}</h1>
      {data.items.length === 0 ? (
        <div className="space-y-4">
          <p className="text-stone-500">{t('my.empty')}</p>
          <ButtonLink to="/">{t('my.findEvents')}</ButtonLink>
        </div>
      ) : (
        <ul className="space-y-3">
          {data.items.map((o) => (
            <li key={o.id}>
              <Link
                to={`/orders/${o.id}`}
                className="flex animate-rise items-center gap-4 rounded-2xl bg-white p-3 ring-1 ring-stone-200 transition-[box-shadow,scale] duration-150 ease-out hover:ring-stone-300 active:scale-[0.99]"
              >
                <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                  <Cover event={o.event} orbClassName="w-[70%]" />
                </div>
                <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{o.event.title}</p>
                    <p className="text-sm text-stone-600">
                      {dateTime(o.event.starts_at, o.event.timezone)} · {o.event.venue_name}
                    </p>
                    {/* Counted from the order lines: a paid order has no tickets until it is paid. */}
                    <p className="text-sm text-stone-500">
                      {t('order.tickets', { n: o.items.reduce((n, i) => n + i.quantity, 0) })}
                      {o.total > 0 && ` · ${money(o.total, o.currency)}`}
                    </p>
                  </div>
                  <span className="shrink-0">
                    <OrderStatusBadge status={o.status} />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
