import { useCallback, useEffect, useRef, useState } from 'react'

// Loads data when `key` changes; optional polling.
// - `data`/`error` belong to the current key only: a record loaded for another
//   key is never returned, so a page cannot act on the previous record.
// - Every request and every `setData` takes a sequence number; a response is
//   applied only if nothing newer started since, so an old poll cannot
//   overwrite a fresher mutation result or a later request.
export function useLoad<T>(load: () => Promise<T>, key: string, pollMs?: number) {
  const [state, setState] = useState<{ key: string | null; data: T | null; error: unknown }>({
    key: null,
    data: null,
    error: null,
  })
  const loadRef = useRef(load)
  const keyRef = useRef(key)
  const seqRef = useRef(0)
  const inFlightRef = useRef(0)
  useEffect(() => {
    loadRef.current = load
    keyRef.current = key
  })

  const run = useCallback(async (forKey: string) => {
    const seq = ++seqRef.current
    inFlightRef.current++
    try {
      const data = await loadRef.current()
      if (seq === seqRef.current && forKey === keyRef.current) setState({ key: forKey, data, error: null })
    } catch (error) {
      if (seq === seqRef.current && forKey === keyRef.current) {
        setState((s) => ({ key: forKey, data: s.key === forKey ? s.data : null, error }))
      }
    } finally {
      inFlightRef.current--
    }
  }, [])

  useEffect(() => {
    run(key)
    if (!pollMs) return
    const tick = () => {
      if (!document.hidden && inFlightRef.current === 0) run(key)
    }
    const onVisible = () => {
      if (!document.hidden) run(key)
    }
    const id = setInterval(tick, pollMs)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [key, pollMs, run])

  const setData = useCallback((data: T) => {
    seqRef.current++
    setState({ key: keyRef.current, data, error: null })
  }, [])

  const current = state.key === key
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    isLoading: !current,
    reload: () => {
      run(keyRef.current)
    },
    setData,
  }
}
