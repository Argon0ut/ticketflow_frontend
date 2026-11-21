import type { MessageKey } from '../i18n/dictionaries'

// Each check is [from, to, message key]. Values are `datetime-local` strings in
// one time zone, so plain string comparison orders them correctly. A pair with
// an empty side is skipped (optional fields). Returns the first violated key.
export function firstOrderError(checks: Array<[from: string, to: string, key: MessageKey]>): MessageKey | null {
  for (const [from, to, key] of checks) {
    if (from && to && from >= to) return key
  }
  return null
}
