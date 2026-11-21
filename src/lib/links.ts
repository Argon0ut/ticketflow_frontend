// Backend links are absolute (WEB_BASE_URL + path); keep in-app navigation for them.
export function appPath(link: string) {
  try {
    const url = new URL(link, window.location.origin)
    return url.pathname + url.search
  } catch {
    return link
  }
}

// Post-login destination from `?next=`. Only same-origin absolute paths are
// accepted; backslashes and control characters are rejected because browsers
// treat `/\host` like `//host`.
export function safeNext(raw: string | null, origin = window.location.origin): string {
  if (!raw || !raw.startsWith('/')) return '/'
  for (const ch of raw) {
    const code = ch.charCodeAt(0)
    if (ch === '\\' || code < 0x20 || code === 0x7f) return '/'
  }
  try {
    const u = new URL(raw, origin)
    const path = u.pathname + u.search + u.hash
    // Dot-segments normalise `/.//host` to `//host`, which is protocol-relative.
    return u.origin === origin && !path.startsWith('//') ? path : '/'
  } catch {
    return '/'
  }
}
