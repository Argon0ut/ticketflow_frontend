import { Outlet } from 'react-router'

import { useAuth } from '../auth/context'
import { useI18n } from '../i18n/context'
import { BecomeOrganizerPage } from '../pages/organizer/ProfilePage'
import { Notice } from './ui'

// Organizer screens need the organizer role, which the backend grants when the
// user saves an organizer profile. Without it, show that form instead.
export function RequireOrganizer() {
  const { user } = useAuth()
  if (!user?.roles.includes('organizer')) return <BecomeOrganizerPage />
  return <Outlet />
}

export function RequireAdmin() {
  const { user } = useAuth()
  const { t } = useI18n()
  if (!user?.roles.includes('platform_admin')) return <Notice tone="warning">{t('error.forbidden')}</Notice>
  return <Outlet />
}
