import { api, ApiError, hasSession, setTokens } from './client'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => {
  vi.unstubAllGlobals()
  setTokens(null)
})

describe('api client errors', () => {
  it('maps a FastAPI 422 detail list to validation_error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(422, { detail: [{ msg: 'too short' }, { msg: 'bad' }] })))
    const err = await api.me().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ code: 'validation_error', message: 'too short; bad', status: 422 })
  })

  it('keeps the wrapped error format working', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(422, { error: { code: 'validation_error', message: 'm' } })))
    await expect(api.me()).rejects.toMatchObject({ code: 'validation_error', message: 'm' })
  })

  it('keeps the session when refresh fails on a network error', async () => {
    setTokens({ access_token: 'a', refresh_token: 'r' })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, {}))
      .mockRejectedValueOnce(new TypeError('offline'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(api.me()).rejects.toBeDefined()
    expect(hasSession()).toBe(true)
  })

  it('drops the session when refresh is rejected', async () => {
    setTokens({ access_token: 'a', refresh_token: 'r' })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(401, {})))
    await expect(api.me()).rejects.toBeDefined()
    expect(hasSession()).toBe(false)
  })

  it('keeps the session when refresh gets a 5xx (backend restarting)', async () => {
    setTokens({ access_token: 'a', refresh_token: 'r' })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(502, {})))
    await expect(api.me()).rejects.toBeDefined()
    expect(hasSession()).toBe(true)
  })
})
