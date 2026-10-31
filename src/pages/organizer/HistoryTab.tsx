import { useState } from 'react'

import { api } from '../../api/client'
import { Empty, Pager, Select } from '../../components/kit'
import { ErrorBox, Field, Spinner } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import type { MessageKey } from '../../i18n/dictionaries'
import { useManagedEvent } from './eventContext'
import { HISTORY_ACTIONS } from './eventLabels'

const LIMIT = 50

// Read-only activity timeline (SRS 4.16).
export function HistoryTab() {
  const { t, dateTime } = useI18n()
  const { event } = useManagedEvent()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [action, setAction] = useState('')
  const [offset, setOffset] = useState(0)
  const { data, error, reload } = useLoad(
    () => api.history(event.id, { date_from: from || undefined, date_to: to || undefined, action: action || undefined, limit: LIMIT, offset }),
    JSON.stringify([event.id, from, to, action, offset]),
  )
  const label = (a: string) => {
    const key = `action.${a}` as MessageKey
    return (HISTORY_ACTIONS as readonly string[]).includes(a) ? t(key) : a
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('org.dateFrom')} type="date" value={from} onChange={(e) => (setFrom(e.target.value), setOffset(0))} />
        <Field label={t('org.dateTo')} type="date" value={to} onChange={(e) => (setTo(e.target.value), setOffset(0))} />
        <Select label={t('org.activity')} value={action} onChange={(e) => (setAction(e.target.value), setOffset(0))}>
          <option value="">{t('org.all')}</option>
          {HISTORY_ACTIONS.map((a) => (
            <option key={a} value={a}>
              {label(a)}
            </option>
          ))}
        </Select>
      </div>
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('org.noHistory')}</Empty>
      ) : (
        <>
          <ol className="space-y-2 border-l-2 border-slate-200 pl-4">
            {data.items.map((h) => (
              <li key={h.id} className="relative">
                <span className="absolute -left-[1.4rem] top-1.5 size-2.5 rounded-full bg-indigo-500" aria-hidden />
                <p className="text-sm">
                  <span className="font-semibold">{label(h.action)}</span> · {h.description}
                </p>
                <p className="text-xs text-slate-500">
                  {dateTime(h.created_at, event.timezone)}
                  {h.actor_name && ` · ${h.actor_name}`}
                </p>
              </li>
            ))}
          </ol>
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </div>
  )
}
