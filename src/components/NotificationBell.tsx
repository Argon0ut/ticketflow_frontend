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
      className="relative inline-flex size-11 items-center justify-center rounded-full text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-950"
      aria-label={unread ? `${t('notif.title')}: ${unread}` : t('notif.title')}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {unread > 0 && (
        <span className="absolute right-1 top-1 h-[18px] min-w-[18px] rounded-full bg-rose-600 px-1 text-center text-[11px] font-semibold leading-[18px] text-white tabular-nums ring-2 ring-stone-50">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  )
}
