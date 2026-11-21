import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'

import { useAuth } from '../auth/context'
import { useI18n } from '../i18n/context'
import { LOCALES } from '../i18n/dictionaries'
import { NotificationBell } from './NotificationBell'

// Strong ease-out: the menu answers the tap at once, then settles.
const EASE_OUT = 'ease-[cubic-bezier(0.23,1,0.32,1)]'

export function Layout() {
  const { t, locale, setLocale } = useI18n()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const signOut = async () => {
    closeMenu()
    await logout()
    navigate('/')
  }

  const rowLink = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:text-slate-900'}`
  const menuLink = ({ isActive }: { isActive: boolean }) =>
    `block rounded-xl px-3 py-3 font-medium ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700 active:bg-slate-100'}`

  // The same links sit in the header row on wider screens and in the menu on phones.
  const links = (className: typeof rowLink, onClick?: () => void) => (
    <>
      <NavLink to="/" end className={className} onClick={onClick}>
        {t('nav.events')}
      </NavLink>
      {user ? (
        <>
          <NavLink to="/orders" className={className} onClick={onClick}>
            {t('nav.myTickets')}
          </NavLink>
          <NavLink to="/organizer" className={className} onClick={onClick}>
            {t('nav.organizer')}
          </NavLink>
          <NavLink to="/support" className={className} onClick={onClick}>
            {t('support.title')}
          </NavLink>
          {user.roles.includes('platform_admin') && (
            <NavLink to="/admin" className={className} onClick={onClick}>
              {t('admin.title')}
            </NavLink>
          )}
        </>
      ) : (
        <>
          <NavLink to="/login" className={className} onClick={onClick}>
            {t('nav.login')}
          </NavLink>
          <NavLink to="/register" className={className} onClick={onClick}>
            {t('nav.register')}
          </NavLink>
        </>
      )}
    </>
  )

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      {/* Tapping outside the open menu closes it. */}
      {menuOpen && <div className="fixed inset-0 z-[5] sm:hidden" aria-hidden onClick={closeMenu} />}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-5xl items-center gap-x-1 px-4 py-2 sm:flex-wrap sm:gap-x-2 sm:gap-y-1 sm:py-3">
          <Link to="/" className="mr-auto text-lg font-extrabold tracking-tight text-indigo-700">
            {t('brand')}
          </Link>
          <nav className="hidden items-center gap-x-2 sm:flex">{links(rowLink)}</nav>
          {user && <NotificationBell />}
          <div className="hidden items-center gap-x-2 sm:flex">
            {user && (
              <button
                type="button"
                onClick={signOut}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
                title={user.email}
              >
                {t('nav.logout')}
              </button>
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
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="phone-menu"
            aria-label={t('nav.menu')}
            className="-mr-2 inline-flex size-11 items-center justify-center rounded-xl text-slate-700 transition-[scale] duration-150 ease-out active:scale-[0.94] sm:hidden"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>

        {/* Phone menu: grows out of the menu button, so it scales from the top right. */}
        <div
          id="phone-menu"
          inert={!menuOpen}
          className={`absolute right-3 top-full mt-2 w-72 max-w-[calc(100vw-1.5rem)] origin-top-right rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10 transition-[opacity,scale,translate] sm:hidden motion-reduce:scale-100 motion-reduce:translate-y-0 ${EASE_OUT} ${
            menuOpen ? 'scale-100 opacity-100 duration-200' : 'pointer-events-none -translate-y-1 scale-95 opacity-0 duration-150'
          }`}
        >
          <nav className="flex flex-col">{links(menuLink, closeMenu)}</nav>
          <div className="my-2 h-px bg-slate-100" />
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label={t('common.language')}>
            {LOCALES.map((l) => (
              <button
                key={l.code}
                lang={l.code}
                type="button"
                onClick={() => setLocale(l.code)}
                aria-pressed={l.code === locale}
                className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${l.code === locale ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'}`}
              >
                {l.label}
              </button>
            ))}
          </div>
          {user && (
            <>
              <div className="my-2 h-px bg-slate-100" />
              <p className="truncate px-3 pt-1 text-xs text-slate-500">{user.email}</p>
              <button type="button" onClick={signOut} className="block w-full rounded-xl px-3 py-3 text-left font-medium text-slate-700 active:bg-slate-100">
                {t('nav.logout')}
              </button>
            </>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
