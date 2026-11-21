import { Link, NavLink, Outlet, useNavigate } from 'react-router'

import { useAuth } from '../auth/context'
import { useI18n } from '../i18n/context'
import { LOCALES } from '../i18n/dictionaries'
import { NotificationBell } from './NotificationBell'

export function Layout() {
  const { t, locale, setLocale } = useI18n()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const nav = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:text-slate-900'}`

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-3">
          <Link to="/" className="mr-auto text-lg font-extrabold tracking-tight text-indigo-700">
            {t('brand')}
          </Link>
          <NavLink to="/" end className={nav}>
            {t('nav.events')}
          </NavLink>
          {user ? (
            <>
              <NavLink to="/orders" className={nav}>
                {t('nav.myTickets')}
              </NavLink>
              <NavLink to="/organizer" className={nav}>
                {t('nav.organizer')}
              </NavLink>
              <NavLink to="/support" className={nav}>
                {t('support.title')}
              </NavLink>
              {user.roles.includes('platform_admin') && (
                <NavLink to="/admin" className={nav}>
                  {t('admin.title')}
                </NavLink>
              )}
              <NotificationBell />
              <button
                type="button"
                onClick={async () => {
                  await logout()
                  navigate('/')
                }}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
                title={user.email}
              >
                {t('nav.logout')}
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={nav}>
                {t('nav.login')}
              </NavLink>
              <NavLink to="/register" className={nav}>
                {t('nav.register')}
              </NavLink>
            </>
          )}
          <div className="ml-1 flex gap-1" role="group" aria-label={t('common.language')}>
            {LOCALES.map((l) => (
              <button
                key={l.code}
                lang={l.code}
                type="button"
                onClick={() => setLocale(l.code)}
                aria-pressed={l.code === locale}
                className={`rounded px-1.5 py-1 text-xs font-semibold ${l.code === locale ? 'text-indigo-700' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
