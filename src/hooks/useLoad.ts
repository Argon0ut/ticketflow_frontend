import { useCallback, useEffect, useRef, useState } from 'react'

// Loads data when `key` changes; optional polling. Responses for an outdated
// key are dropped, so fast typing in a search box cannot show stale results.
export function useLoad<T>(load: () => Promise<T>, key: string, pollMs?: number) {
  const [state, setState] = useState<{ key: string | null; data: T | null; error: unknown }>({
    key: null,
    data: null,
    error: null,
  })
  const loadRef = useRef(load)
  const keyRef = useRef(key)
  useEffect(() => {
    loadRef.current = load
    keyRef.current = key
  })

  const run = useCallback(async (forKey: string) => {
    try {
      const data = await loadRef.current()
      if (forKey === keyRef.current) setState({ key: forKey, data, error: null })
    } catch (error) {
      if (forKey === keyRef.current) setState((s) => ({ ...s, key: forKey, error }))
    }
  }, [])

  useEffect(() => {
    run(key)
    if (!pollMs) return
    const id = setInterval(() => run(key), pollMs)
    return () => clearInterval(id)
  }, [key, pollMs, run])

  const setData = useCallback((data: T) => setState((s) => ({ ...s, data })), [])

  return {
    data: state.data,
    error: state.error,
    isLoading: state.key !== key,
    reload: () => run(keyRef.current),
    setData,
  }
}
