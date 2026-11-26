import { Link, Outlet, useNavigate, useParams } from 'react-router'

import { api } from '../../api/client'
import { Badge, Tabs } from '../../components/kit'
import { ErrorBox, Spinner } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import type { ManagedEventContext } from './eventContext'
import { EventForm } from './EventForm'
import { PHASE_TONE } from './eventLabels'

export function NewEventPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  return (
    <section className="mx-auto max-w-3xl space-y-4">
      <Link to="/organizer" className="text-sm text-stone-950 underline decoration-stone-300 underline-offset-4 hover:decoration-stone-950">
        ← {t('org.title')}
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">{t('org.event.create')}</h1>
      <p className="text-sm text-stone-600">{t('org.event.createHint')}</p>
      <EventForm
        submitLabel={t('org.event.createSubmit')}
        onSubmit={async (body) => {
          const event = await api.createEvent(body)
          navigate(`/organizer/events/${event.id}/tickets`)
        }}
      />
    </section>
  )
}

export function EventManageLayout() {
  const { eventId = '' } = useParams()
  const { t, dateTime } = useI18n()
  const { data: event, error, reload, setData } = useLoad(() => api.organizerEvent(eventId), eventId)

  if (error && !event) return <ErrorBox error={error} onRetry={reload} />
  if (!event) return <Spinner />

  const base = `/organizer/events/${event.id}`
  const context: ManagedEventContext = { event, setEvent: setData, reload }

  return (
    <section className="space-y-5">
      <div>
        <Link to="/organizer" className="text-sm text-stone-950 underline decoration-stone-300 underline-offset-4 hover:decoration-stone-950">
          ← {t('org.title')}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">{event.title}</h1>
          <Badge tone={PHASE_TONE[event.phase]}>{t(`phase.${event.phase}`)}</Badge>
          {event.visibility !== 'public' && <Badge>{t(`visibility.${event.visibility}`)}</Badge>}
          {event.is_suspended && <Badge tone="danger">{t('org.suspended')}</Badge>}
          {event.paid_sales_status === 'suspended' && <Badge tone="danger">{t('admin.paidSales')}: {t('paidStatus.suspended')}</Badge>}
        </div>
        <p className="text-sm text-stone-500">
          {dateTime(event.starts_at, event.timezone)} · {event.venue_name}, {event.venue_city}
        </p>
      </div>
      <Tabs
        items={[
          { to: base, label: t('org.tab.overview'), end: true },
          { to: `${base}/tickets`, label: t('org.tab.tickets') },
          { to: `${base}/paid-sales`, label: t('org.tab.paidSales') },
          { to: `${base}/attendees`, label: t('org.tab.attendees') },
          { to: `${base}/orders`, label: t('org.tab.orders') },
          { to: `${base}/staff`, label: t('org.tab.staff') },
          { to: `${base}/campaigns`, label: t('org.tab.campaigns') },
          { to: `${base}/analytics`, label: t('org.tab.analytics') },
          { to: `${base}/history`, label: t('org.tab.history') },
          { to: `${base}/support`, label: t('org.tab.support') },
        ]}
      />
      <Outlet key={event.id} context={context} />
    </section>
  )
}
