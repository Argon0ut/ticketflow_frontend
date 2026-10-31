import { useState } from 'react'

import { api, type CaseStatus } from '../../api/client'
import { Empty, Pager, Select } from '../../components/kit'
import { ErrorBox, Spinner } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import { CaseList } from '../support/SupportPages'
import { CASE_STATUSES } from '../support/supportLabels'
import { useManagedEvent } from './eventContext'

const LIMIT = 20

// Attendee support cases about this event, handled by the organizer's team.
export function EventSupportTab() {
  const { t } = useI18n()
  const { event } = useManagedEvent()
  const [status, setStatus] = useState<CaseStatus | ''>('')
  const [offset, setOffset] = useState(0)
  const { data, error, reload } = useLoad(
    () => api.cases({ scope: 'all', event_id: event.id, case_status: status || undefined, limit: LIMIT, offset }),
    JSON.stringify([event.id, status, offset]),
  )

  return (
    <div className="space-y-4">
      <div className="w-56">
        <Select label={t('org.status')} value={status} onChange={(e) => (setStatus(e.target.value as CaseStatus | ''), setOffset(0))}>
          <option value="">{t('org.all')}</option>
          {CASE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`caseStatus.${s}`)}
            </option>
          ))}
        </Select>
      </div>
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('support.none')}</Empty>
      ) : (
        <>
          <CaseList cases={data.items} />
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </div>
  )
}
