import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'

import { useAuth } from '../auth/context'
import { useI18n } from '../i18n/context'
import { LOCALES } from '../i18n/dictionaries'
import { LogoMark } from './art'
import { NotificationBell } from './NotificationBell'

const YEAR = new Date().getFullYear()

// Language switch as a segmented control; the white thumb slides to the chosen language.
function LanguageSwitch({ className = '' }: { className?: string }) {
  const { t, locale, setLocale } = useI18n()
  const index = LOCALES.findIndex((l) => l.code === locale)
  return (
    <div className={`relative grid grid-cols-3 rounded-full bg-stone-100 p-0.5 ${className}`} role="group" aria-label={t('common.language')}>
      <span
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-full bg-white shadow-sm ring-1 ring-stone-200/70 transition-transform duration-200 ease-in-out motion-reduce:transition-none"
        style={{ transform: `translateX(${index * 100}%)` }}
      />
      {LOCALES.map((l) => (
        <button
          key={l.code}
          lang={l.code}
          type="button"
          onClick={() => setLocale(l.code)}
          aria-pressed={l.code === locale}
          className={`relative rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors duration-200 ${l.code === locale ? 'text-stone-950' : 'text-stone-500 hover:text-stone-900'}`}
        >
          {l.label}
        </button>
      ))}
    </div>
  )
}

export function Layout() {
  const { t } = useI18n()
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
    `rounded-full px-3 py-2 text-sm font-medium transition-colors duration-150 ${isActive ? 'bg-stone-100 text-stone-950' : 'text-stone-600 hover:text-stone-950'}`
  const menuLink = ({ isActive }: { isActive: boolean }) =>
    `block rounded-xl px-3 py-3 font-medium ${isActive ? 'bg-stone-100 text-stone-950' : 'text-stone-700 active:bg-stone-100'}`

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
      ) : null}
    </>
  )

  return (
    <div className="flex min-h-dvh flex-col bg-stone-50 text-stone-950">
      {/* Tapping outside the open menu closes it. */}
      {menuOpen && <div className="fixed inset-0 z-[5] sm:hidden" aria-hidden onClick={closeMenu} />}
      <header className="sticky top-0 z-10 border-b border-stone-200/70 bg-stone-50/80 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-x-1 px-4 sm:gap-x-2 sm:px-6">
          <Link to="/" className="mr-4 flex items-center gap-2 text-[17px] font-semibold tracking-tight" onClick={closeMenu}>
            <LogoMark className="size-7" />
            {t('brand')}
          </Link>
          <nav className="mr-auto hidden items-center gap-x-1 sm:flex">{links(rowLink)}</nav>
          <span className="mr-auto sm:hidden" />
          {user && <NotificationBell />}
          <div className="hidden items-center gap-x-2 sm:flex">
            <LanguageSwitch />
            {user ? (
              <button
                type="button"
                onClick={signOut}
                className="rounded-full px-3 py-2 text-sm font-medium text-stone-600 transition-colors hover:text-stone-950"
                title={user.email}
              >
                {t('nav.logout')}
              </button>
            ) : (
              <>
                <Link to="/login" className="rounded-full bg-white px-4 py-2 text-sm font-medium shadow-xs ring-1 ring-stone-200 transition-[background-color,scale] duration-150 ease-out ring-inset hover:bg-stone-50 active:scale-[0.97]">
                  {t('nav.login')}
                </Link>
                <Link to="/register" className="rounded-full bg-stone-950 px-4 py-2 text-sm font-medium text-white transition-[background-color,scale] duration-150 ease-out hover:bg-stone-800 active:scale-[0.97]">
                  {t('nav.register')}
                </Link>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="phone-menu"
            aria-label={t('nav.menu')}
            className="-mr-2 inline-flex size-11 items-center justify-center rounded-full text-stone-800 transition-[scale] duration-150 ease-out active:scale-[0.94] sm:hidden"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden>
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 8h16M4 16h16" />}
            </svg>
          </button>
        </div>

        {/* Phone menu: grows out of the menu button, so it scales from the top right. */}
        <div
          id="phone-menu"
          inert={!menuOpen}
          className={`absolute right-3 top-full mt-2 w-72 max-w-[calc(100vw-1.5rem)] origin-top-right rounded-3xl bg-white p-2 shadow-2xl shadow-stone-950/10 ring-1 ring-stone-200 transition-[opacity,scale,translate] ease-out sm:hidden motion-reduce:scale-100 motion-reduce:translate-y-0 ${
            menuOpen ? 'scale-100 opacity-100 duration-200' : 'pointer-events-none -translate-y-1 scale-95 opacity-0 duration-150'
          }`}
        >
          <nav className="flex flex-col">{links(menuLink, closeMenu)}</nav>
          {!user && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Link to="/login" onClick={closeMenu} className="rounded-full py-3 text-center font-medium ring-1 ring-stone-200 ring-inset active:bg-stone-100">
                {t('nav.login')}
              </Link>
              <Link to="/register" onClick={closeMenu} className="rounded-full bg-stone-950 py-3 text-center font-medium text-white">
                {t('nav.register')}
              </Link>
            </div>
          )}
          <div className="my-2 h-px bg-stone-100" />
          <LanguageSwitch className="[&_button]:py-2.5 [&_button]:text-sm" />
          {user && (
            <>
              <div className="my-2 h-px bg-stone-100" />
              <p className="truncate px-3 pt-1 text-xs text-stone-500">{user.email}</p>
              <button type="button" onClick={signOut} className="block w-full rounded-xl px-3 py-3 text-left font-medium text-stone-700 active:bg-stone-100">
                {t('nav.logout')}
              </button>
            </>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        <Outlet />
      </main>
      <footer className="border-t border-stone-200/70 print:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-6 text-sm text-stone-500 sm:px-6">
          <LogoMark className="size-5 text-stone-400" />
          <span>© {YEAR} {t('brand')}</span>
        </div>
      </footer>
    </div>
  )
}
