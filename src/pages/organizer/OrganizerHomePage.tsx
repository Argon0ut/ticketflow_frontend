import { useState } from 'react'
import { Link } from 'react-router'

import { api, type EventPhase } from '../../api/client'
import { Badge, Empty, Pager, Stat } from '../../components/kit'
import { ButtonLink, ErrorBox, PageTitle, Spinner } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import { PHASE_TONE, PHASES } from './eventLabels'

const LIMIT = 20

// Organizer dashboard: events grouped as Upcoming / Active / Completed /
// Cancelled (SRS 4.16) plus drafts.
export function OrganizerHomePage() {
  const { t, dateTime } = useI18n()
  const [phase, setPhase] = useState<EventPhase | ''>('')
  const [offset, setOffset] = useState(0)
  const dashboard = useLoad(() => api.organizerDashboard(), 'dashboard')
  const events = useLoad(
    () => api.organizerEvents({ phase: phase || undefined, limit: LIMIT, offset }),
    `${phase}:${offset}`,
  )
  const counts = dashboard.data?.counts ?? {}

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle title={t('org.title')} />
        <h1 className="text-2xl font-bold">{t('org.title')}</h1>
        <div className="flex gap-2">
          <ButtonLink to="/organizer/profile" variant="secondary">
            {t('org.profile.title')}
          </ButtonLink>
          <ButtonLink to="/organizer/events/new">+ {t('org.event.create')}</ButtonLink>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {PHASES.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => {
              setPhase(phase === p ? '' : p)
              setOffset(0)
            }}
            aria-pressed={phase === p}
            className={`rounded-2xl border p-4 text-left transition ${phase === p ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white hover:border-indigo-300'}`}
          >
            <p className="text-sm text-slate-500">{t(`phase.${p}`)}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{counts[p] ?? 0}</p>
          </button>
        ))}
      </div>

      {dashboard.data && dashboard.data.events.length > 0 && !phase && (
        <div className="grid gap-3 sm:grid-cols-3">
          {dashboard.data.events.slice(0, 3).map((e) => (
            <Link key={e.id} to={`/organizer/events/${e.id}`} className="block">
              <Stat
                label={e.title}
                value={e.tickets_sold}
                sub={`${t('org.checkedIn')}: ${e.checked_in} · ${t(`phase.${e.phase}`)}`}
              />
            </Link>
          ))}
        </div>
      )}

      {events.error ? (
        <ErrorBox error={events.error} onRetry={events.reload} />
      ) : !events.data ? (
        <Spinner />
      ) : events.data.items.length === 0 ? (
        <Empty>{t('org.noEvents')}</Empty>
      ) : (
        <>
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {events.data.items.map((e) => (
              <li key={e.id}>
                <Link to={`/organizer/events/${e.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{e.title}</p>
                    <p className="text-sm text-slate-500">
                      {dateTime(e.starts_at, e.timezone)} · {e.venue_city}
                    </p>
                  </div>
                  <Badge tone={PHASE_TONE[e.phase]}>{t(`phase.${e.phase}`)}</Badge>
                </Link>
              </li>
            ))}
          </ul>
          <Pager total={events.data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </section>
  )
}
