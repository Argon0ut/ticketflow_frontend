import { safeNext } from './links'

describe('safeNext', () => {
  it('keeps same-site paths', () => {
    expect(safeNext('/orders/1?x=1#a')).toBe('/orders/1?x=1#a')
  })

  it.each([
    '/\\evil.example',
    '//evil.example',
    'https://evil.example',
    'javascript:alert(1)',
    '/\tevil',
    '',
    null,
  ])('rejects %j', (raw) => {
    expect(safeNext(raw)).toBe('/')
  })

  it('rejects a backslash that arrives percent-decoded from the query string', () => {
    const raw = new URLSearchParams('next=/%5Cevil.example').get('next')
    expect(raw).toBe('/\\evil.example')
    expect(safeNext(raw)).toBe('/')
  })
})

describe('safeNext dot-segments', () => {
  it.each(['/.//evil.example', '/..//evil.example', '/a/..//evil.example', '/%2e//evil.example'])(
    'rejects %s, which normalises to a protocol-relative path',
    (raw) => {
      expect(safeNext(raw)).toBe('/')
    },
  )
})
