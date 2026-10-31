// Event times are wall-clock times in the event's own time zone (Asia/Almaty by
// default), not the browser's. These helpers convert between a
// <input type="datetime-local"> value and an ISO instant for that zone.

function zoneOffsetMs(utcMs: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs))
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - utcMs
}

/** "2026-11-14T18:00" in `timeZone` → ISO instant (UTC). */
export function zonedToIso(local: string, timeZone: string): string {
  const [date, time = '00:00'] = local.split('T')
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, h, min)
  // Two passes settle the offset across DST changes.
  const first = guess - zoneOffsetMs(guess, timeZone)
  return new Date(guess - zoneOffsetMs(first, timeZone)).toISOString()
}

/** ISO instant → "YYYY-MM-DDTHH:mm" wall clock in `timeZone`. */
export function isoToZoned(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}

/** Optional field: empty input ↔ null. */
export const optionalZonedToIso = (local: string, timeZone: string) => (local ? zonedToIso(local, timeZone) : null)
export const optionalIsoToZoned = (iso: string | null | undefined, timeZone: string) => (iso ? isoToZoned(iso, timeZone) : '')
