import { act, renderHook } from '@testing-library/react'

import { useLoad } from './useLoad'

function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('useLoad', () => {
  it('drops previous data when key changes', async () => {
    const b = deferred<{ id: string }>()
    const load = vi.fn<() => Promise<{ id: string }>>()
    load.mockResolvedValueOnce({ id: 'A' }).mockReturnValueOnce(b.promise)
    const { result, rerender } = renderHook(({ k }) => useLoad(load, k), { initialProps: { k: 'A' } })
    await act(async () => {})
    expect(result.current.data).toEqual({ id: 'A' })
    rerender({ k: 'B' })
    expect(result.current.data).toBeNull()
    expect(result.current.isLoading).toBe(true)
  })

  it('shows error of new key', async () => {
    const load = vi.fn<() => Promise<{ id: string }>>()
    load.mockResolvedValueOnce({ id: 'A' }).mockRejectedValueOnce(new Error('boom'))
    const { result, rerender } = renderHook(({ k }) => useLoad(load, k), { initialProps: { k: 'A' } })
    await act(async () => {})
    rerender({ k: 'B' })
    await act(async () => {})
    expect(result.current.error).toBeInstanceOf(Error)
    expect(result.current.data).toBeNull()
  })

  it('setData wins over older in-flight poll', async () => {
    vi.useFakeTimers()
    const poll = deferred<{ v: number }>()
    const load = vi.fn<() => Promise<{ v: number }>>()
    load.mockResolvedValueOnce({ v: 0 }).mockReturnValueOnce(poll.promise)
    const { result } = renderHook(() => useLoad(load, 'k', 1000))
    await act(async () => {})
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(load).toHaveBeenCalledTimes(2)
    act(() => result.current.setData({ v: 2 }))
    await act(async () => {
      poll.resolve({ v: 1 })
    })
    expect(result.current.data?.v).toBe(2)
  })

  it('later request wins over earlier same-key request', async () => {
    const first = deferred<{ v: number }>()
    const second = deferred<{ v: number }>()
    const load = vi.fn<() => Promise<{ v: number }>>()
    load.mockResolvedValueOnce({ v: 0 }).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const { result } = renderHook(() => useLoad(load, 'k'))
    await act(async () => {})
    act(() => result.current.reload())
    act(() => result.current.reload())
    await act(async () => {
      second.resolve({ v: 2 })
    })
    await act(async () => {
      first.resolve({ v: 1 })
    })
    expect(result.current.data?.v).toBe(2)
  })

  it('no overlapping polls', async () => {
    vi.useFakeTimers()
    const load = vi.fn<() => Promise<number>>(() => new Promise(() => {}))
    renderHook(() => useLoad(load, 'k', 1000))
    await act(async () => {
      vi.advanceTimersByTime(3000)
    })
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('ignores setData from a previous key and keeps the new key load', async () => {
    const b = deferred<{ id: string }>()
    const load = vi.fn<() => Promise<{ id: string }>>()
    load.mockResolvedValueOnce({ id: 'A' }).mockReturnValueOnce(b.promise)
    const { result, rerender } = renderHook(({ k }) => useLoad(load, k), { initialProps: { k: 'A' } })
    await act(async () => {})
    const setDataForA = result.current.setData
    rerender({ k: 'B' })
    act(() => setDataForA({ id: 'A-mutated' }))
    expect(result.current.data).toBeNull()
    await act(async () => b.resolve({ id: 'B' }))
    expect(result.current.data).toEqual({ id: 'B' })
  })

  it('setData accepts an updater of the current data', async () => {
    const load = vi.fn<() => Promise<{ n: number }>>().mockResolvedValue({ n: 1 })
    const { result } = renderHook(() => useLoad(load, 'K'))
    await act(async () => {})
    act(() => result.current.setData((prev) => ({ n: prev.n + 1 })))
    act(() => result.current.setData((prev) => ({ n: prev.n + 1 })))
    expect(result.current.data).toEqual({ n: 3 })
  })
})
