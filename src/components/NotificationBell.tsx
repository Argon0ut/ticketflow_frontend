import { Link, useLocation } from 'react-router'

import { api } from '../api/client'
import { useLoad } from '../hooks/useLoad'
import { useI18n } from '../i18n/context'

const POLL_MS = 30_000

// Unread counter in the header; refreshed periodically and on navigation.
export function NotificationBell() {
  const { t } = useI18n()
  const location = useLocation()
  const { data } = useLoad(() => api.notifications({ unread_only: true, limit: 1 }), location.pathname, POLL_MS)
  const unread = data?.unread ?? 0
  return (
    <Link
      to="/notifications"
      className="relative rounded-lg px-2.5 py-2 text-slate-600 hover:text-slate-900"
      aria-label={unread ? `${t('notif.title')}: ${unread}` : t('notif.title')}
    >
      <span aria-hidden>🔔</span>
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-red-600 px-1 text-center text-xs font-bold text-white tabular-nums">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  )
}
