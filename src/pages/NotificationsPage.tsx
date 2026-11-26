import { useState } from 'react'
import { Link } from 'react-router'

import { api, type Notification } from '../api/client'
import { Checkbox, Empty, Pager } from '../components/kit'
import { Button, ErrorBox, PageTitle, Spinner } from '../components/ui'
import { useLoad } from '../hooks/useLoad'
import { useI18n } from '../i18n/context'
import { appPath } from '../lib/links'

const LIMIT = 30
// Called from the click handler only, never during render.
const nowIso = () => new Date().toISOString()

// In-app notifications (SRS 4.10); the same events also go out by email.
export function NotificationsPage() {
  const { t, dateTime } = useI18n()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [offset, setOffset] = useState(0)
  const { data, error, reload, setData } = useLoad(
    () => api.notifications({ unread_only: unreadOnly, limit: LIMIT, offset }),
    JSON.stringify([unreadOnly, offset]),
  )

  const markRead = async (n: Notification) => {
    if (n.read_at || !data) return
    await api.markRead(n.id).catch(() => {})
    const now = nowIso()
    setData((d) => ({ ...d, unread: Math.max(0, d.unread - 1), items: d.items.map((x) => (x.id === n.id ? { ...x, read_at: now } : x)) }))
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle title={t('notif.title')} />
        <h1 className="text-3xl font-semibold tracking-tight">{t('notif.title')}</h1>
        <div className="flex items-center gap-4">
          <Checkbox label={t('notif.unreadOnly')} checked={unreadOnly} onChange={(v) => (setUnreadOnly(v), setOffset(0))} />
          <Button variant="secondary" disabled={!data?.unread} onClick={async () => (await api.markAllRead(), reload())}>
            {t('notif.markAll')}
          </Button>
        </div>
      </div>
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('notif.none')}</Empty>
      ) : (
        <>
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
            {data.items.map((n) => {
              const body = (
                <>
                  <p className={`${n.read_at ? '' : 'font-semibold'}`}>
                    {!n.read_at && <span className="mr-2 inline-block size-2 rounded-full bg-stone-950" aria-label={t('notif.unread')} />}
                    {n.title}
                  </p>
                  <p className="text-sm text-stone-600">{n.body}</p>
                  <p className="text-xs text-stone-400">{dateTime(n.created_at, 'Asia/Almaty')}</p>
                </>
              )
              return (
                <li key={n.id}>
                  {n.link ? (
                    <Link to={appPath(n.link)} onClick={() => markRead(n)} className="block px-4 py-3 hover:bg-stone-50">
                      {body}
                    </Link>
                  ) : (
                    <button type="button" onClick={() => markRead(n)} className="block w-full px-4 py-3 text-left hover:bg-stone-50">
                      {body}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </section>
  )
}
