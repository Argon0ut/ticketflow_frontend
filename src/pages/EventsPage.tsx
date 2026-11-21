import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { api, type EventSummary } from '../api/client'
import { Button, ErrorBox, PageTitle, Spinner } from '../components/ui'
import { useLoad } from '../hooks/useLoad'
import { useI18n } from '../i18n/context'
import { CATEGORIES } from './organizer/eventLabels'

const PAGE = 12

export function EventsPage() {
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const city = params.get('city') ?? ''
  const category = params.get('category') ?? ''
  const filterKey = JSON.stringify([q, city, category])
  const [search, setSearch] = useState(q)
  // Extra pages belong to the filter they were loaded for; a filter change
  // drops them without an effect.
  const [moreState, setMore] = useState<{ key: string; items: EventSummary[] }>({ key: filterKey, items: [] })
  const more = moreState.key === filterKey ? moreState.items : []
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<unknown>(null)
  const filterRef = useRef(filterKey)
  useEffect(() => {
    filterRef.current = filterKey
  })

  const setParam = (name: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(name, value)
        else next.delete(name)
        return next
      },
      { replace: true },
    )

  // Debounce the text search into the URL.
  useEffect(() => {
    const id = setTimeout(
      () =>
        search.trim() !== q &&
        setParams(
          (prev) => {
            const next = new URLSearchParams(prev)
            if (search.trim()) next.set('q', search.trim())
            else next.delete('q')
            return next
          },
          { replace: true },
        ),
      300,
    )
    return () => clearTimeout(id)
  }, [search, q, setParams])

  // Keep the box in step when `q` changes from outside (back button, link).
  const [seenQ, setSeenQ] = useState(q)
  if (seenQ !== q) {
    setSeenQ(q)
    if (search.trim() !== q) setSearch(q)
  }

  const { data, error, isLoading, reload } = useLoad(
    () => api.events({ q, city, category, limit: PAGE, offset: 0 }),
    filterKey,
  )
  const items = [...(data?.items ?? []), ...more]

  const loadMore = async () => {
    if (loadingMore) return
    const startKey = filterKey
    setLoadingMore(true)
    setMoreError(null)
    try {
      const page = await api.events({ q, city, category, limit: PAGE, offset: items.length })
      if (filterRef.current !== startKey) return
      setMore((m) => ({ key: startKey, items: [...(m.key === startKey ? m.items : []), ...page.items] }))
    } catch (e) {
      if (filterRef.current === startKey) setMoreError(e)
    } finally {
      setLoadingMore(false)
    }
  }

  const control = 'rounded-xl border border-slate-300 bg-white px-3 py-2.5 focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none'

  return (
    <section className="space-y-5">
      <PageTitle title={t('events.title')} />
      <h1 className="text-2xl font-bold">{t('events.title')}</h1>
      <div className="grid gap-2 sm:grid-cols-[1fr_180px_200px]">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('events.search')}
          aria-label={t('events.search')}
          className={control}
        />
        <input
          value={city}
          onChange={(e) => setParam('city', e.target.value)}
          placeholder={t('events.city')}
          aria-label={t('events.city')}
          className={control}
        />
        <select
          value={category}
          onChange={(e) => setParam('category', e.target.value)}
          aria-label={t('events.allCategories')}
          className={control}
        >
          <option value="">{t('events.allCategories')}</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`category.${c}`)}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : isLoading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <p className="text-slate-500">{t('events.empty')}</p>
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((e) => (
              <li key={e.id}>
                <EventCard event={e} />
              </li>
            ))}
          </ul>
          {moreError !== null && <ErrorBox error={moreError} />}
          {data && items.length < data.total && (
            <div className="text-center">
              <Button variant="secondary" onClick={loadMore} disabled={loadingMore}>
                {t('events.loadMore')}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}

function EventCard({ event: e }: { event: EventSummary }) {
  const { t, dateTime } = useI18n()
  return (
    <Link
      to={`/events/${e.id}`}
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-indigo-300 hover:shadow-md"
    >
      {e.cover_image_url ? (
        <img src={e.cover_image_url} alt="" className="aspect-[16/9] w-full object-cover" loading="lazy" />
      ) : (
        <div className="aspect-[16/9] w-full bg-gradient-to-br from-indigo-500 to-sky-400" aria-hidden />
      )}
      <div className="flex flex-1 flex-col p-4">
        <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
          {t(`category.${e.category}`)}
          {e.phase === 'active' && <span className="ml-2 text-emerald-700">● {t('phase.active')}</span>}
        </span>
        <h2 className="mt-1 text-lg font-bold">{e.title}</h2>
        <p className="mt-auto pt-2 text-sm text-slate-600">{dateTime(e.starts_at, e.timezone)}</p>
        <p className="text-sm text-slate-600">
          {e.venue_name}, {e.venue_city}
        </p>
      </div>
    </Link>
  )
}
