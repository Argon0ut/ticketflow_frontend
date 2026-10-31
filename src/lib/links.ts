// Backend links are absolute (WEB_BASE_URL + path); keep in-app navigation for them.
export function appPath(link: string) {
  try {
    const url = new URL(link, window.location.origin)
    return url.pathname + url.search
  } catch {
    return link
  }
}
