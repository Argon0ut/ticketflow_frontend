import { firstOrderError } from './validate'

describe('firstOrderError', () => {
  it('skips pairs with an empty value', () => {
    expect(firstOrderError([['', '2026-05-01T10:00', 'org.validate.regOrder']])).toBeNull()
    expect(firstOrderError([['2026-05-01T10:00', '', 'org.validate.regOrder']])).toBeNull()
  })
  it('rejects equal values', () => {
    expect(firstOrderError([['2026-05-01T10:00', '2026-05-01T10:00', 'org.validate.eventDates']])).toBe('org.validate.eventDates')
  })
  it('rejects a start after the end and returns the first bad key', () => {
    expect(
      firstOrderError([
        ['2026-05-01T08:00', '2026-05-01T09:00', 'org.validate.regOrder'],
        ['2026-05-01T10:00', '2026-05-01T09:00', 'org.validate.eventDates'],
        ['2026-05-02T10:00', '2026-05-01T09:00', 'org.validate.salesOrder'],
      ]),
    ).toBe('org.validate.eventDates')
  })
  it('returns null when everything is ordered', () => {
    expect(firstOrderError([['2026-05-01T09:00', '2026-05-01T10:00', 'org.validate.eventDates']])).toBeNull()
  })
})
