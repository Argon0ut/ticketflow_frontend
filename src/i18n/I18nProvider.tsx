import { useEffect, useMemo, useState, type ReactNode } from 'react'

import { ApiError } from '../api/client'
import { I18nContext, type I18n } from './context'
import { dictionaries, type Locale, type MessageKey } from './dictionaries'

const LOCALE_KEY = 'biletflow.locale'
const INTL_TAG: Record<Locale, string> = { kk: 'kk-KZ', ru: 'ru-KZ', en: 'en-GB' }

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_KEY)
    if (saved && saved in dictionaries) return saved as Locale
  } catch {
    // Storage unavailable; use the browser language.
  }
  const lang = navigator.language.slice(0, 2)
  return lang === 'kk' || lang === 'en' ? lang : 'ru'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale)

  const value = useMemo<I18n>(() => {
    const dict = dictionaries[locale]
    const tag = INTL_TAG[locale]
    return {
      locale,
      setLocale: (l) => {
        setLocaleState(l)
        try {
          localStorage.setItem(LOCALE_KEY, l)
        } catch {
          // Not persisted; applies for this visit.
        }
      },
      t: (key, params) =>
        dict[key].replace(/\{(\w+)\}/g, (m, name: string) => (params && name in params ? String(params[name]) : m)),
      tError: (code) => {
        const key = `error.${code}` as MessageKey
        return key in dict ? dict[key] : dict['error.server']
      },
      errorText: (e) => {
        if (!(e instanceof ApiError)) return dict['error.server']
        const key = `error.${e.code}` as MessageKey
        const detail = e.message && !/^HTTP \d+$/.test(e.message) ? e.message : null
        // Validation errors keep the server's field details after the translated text.
        if (key in dict) return e.code === 'validation_error' && detail ? `${dict[key]} ${detail}` : dict[key]
        return detail ?? dict['error.server']
      },
      money: (amount, currency = 'KZT') =>
        new Intl.NumberFormat(tag, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount),
      dateTime: (iso, timeZone) =>
        new Intl.DateTimeFormat(tag, {
          weekday: 'short',
          day: 'numeric',
          month: 'long',
          hour: '2-digit',
          minute: '2-digit',
          timeZone,
        }).format(new Date(iso)),
      time: (iso, timeZone) =>
        new Intl.DateTimeFormat(tag, { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(iso)),
      dayMonth: (iso, timeZone) => ({
        day: new Intl.DateTimeFormat(tag, { day: 'numeric', timeZone }).format(new Date(iso)),
        month: new Intl.DateTimeFormat(tag, { month: 'short', timeZone }).format(new Date(iso)).replace('.', ''),
      }),
    }
  }, [locale])

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  return <I18nContext value={value}>{children}</I18nContext>
}
