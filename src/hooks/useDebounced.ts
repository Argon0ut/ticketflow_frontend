import { useCallback, useEffect, useRef, useState } from 'react'

/** A value that follows `set` calls after `ms` of quiet, for search boxes. */
export function useDebounced(initial = '', ms = 300) {
  const [value, setValue] = useState(initial)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const set = useCallback(
    (next: string) => {
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setValue(next), ms)
    },
    [ms],
  )
  return [value, set] as const
}
