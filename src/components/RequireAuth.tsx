import { Navigate, Outlet, useLocation } from 'react-router'

import { useAuth } from '../auth/context'
import { Spinner } from './ui'

// Sends signed-out visitors to /login and brings them back afterwards.
export function RequireAuth() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <Spinner />
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  return <Outlet />
}
