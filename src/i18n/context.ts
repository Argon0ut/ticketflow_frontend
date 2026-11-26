import { createContext, use } from 'react'

import type { Locale, MessageKey } from './dictionaries'

export interface I18n {
  locale: Locale
  setLocale: (l: Locale) => void
  t: (key: MessageKey, params?: Record<string, string | number>) => string
  /** Message for an API error code; unknown codes fall back to a generic one. */
  tError: (code: string) => string
  /** Message for any thrown value: translated code, else the server's message, else a generic one. */
  errorText: (e: unknown) => string
  money: (amount: number, currency?: string) => string
  dateTime: (iso: string, timeZone: string) => string
  time: (iso: string, timeZone?: string) => string
  /** Day of month and short month name, for date badges. */
  dayMonth: (iso: string, timeZone: string) => { day: string; month: string }
}

export const I18nContext = createContext<I18n | null>(null)

export function useI18n() {
  const ctx = use(I18nContext)
  if (!ctx) throw new Error('useI18n outside I18nProvider')
  return ctx
}
