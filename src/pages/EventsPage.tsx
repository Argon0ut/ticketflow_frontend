import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { api, type EventCategory, type EventSummary } from '../api/client'
import { Cover, Orb } from '../components/art'
import { ArrowRightIcon, PinIcon, SearchIcon } from '../components/icons'
import { Button, ErrorBox, PageTitle } from '../components/ui'
import { useLoad } from '../hooks/useLoad'
import { useI18n } from '../i18n/context'
import { CATEGORIES } from './organizer/eventLabels'

const PAGE = 12

// The hero's entrance plays once per visit, not every time the visitor comes back to the list.
let introPlayed = false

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
  // While a new filter loads, the previous results stay on screen (dimmed) instead of blinking out.
  const [shown, setShown] = useState<EventSummary[] | null>(null)
  const [seenData, setSeenData] = useState(data)
  if (data && data !== seenData) {
    setSeenData(data)
    setShown(data.items)
  }
  const [intro] = useState(() => !introPlayed)
  useEffect(() => {
    introPlayed = true
  }, [])
  const filtered = Boolean(q || city || category)
  const featured = !filtered && data ? (data.items.find((e) => e.cover_image_url) ?? data.items[0]) : undefined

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

  const rise = (step: number) => (intro ? { className: 'animate-rise', style: { animationDelay: `${step * 60}ms` } } : {})

  return (
    <div className="space-y-10 sm:space-y-14">
      <PageTitle title={t('events.title')} />

      <section className="grid items-center gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <h1 {...rise(0)} className={`max-w-3xl text-4xl font-semibold tracking-[-0.035em] sm:text-6xl ${rise(0).className ?? ''}`}>
            {t('home.title')}
          </h1>
          <p {...rise(1)} className={`max-w-xl text-lg text-stone-600 ${rise(1).className ?? ''}`}>
            {t('home.lead')}
          </p>
          {/* One search bar, as on ticket sites: title and city side by side. */}
          <div
            {...rise(2)}
            className={`flex max-w-2xl flex-col rounded-3xl bg-white p-1.5 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_16px_40px_-20px_rgb(0_0_0/0.18)] ring-1 ring-stone-200 transition-shadow duration-150 focus-within:ring-stone-400 sm:flex-row sm:rounded-full ${rise(2).className ?? ''}`}
          >
            <label className="flex flex-1 items-center gap-2.5 px-4">
              <SearchIcon className="size-5 text-stone-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('events.search')}
                aria-label={t('events.search')}
                className="h-12 w-full bg-transparent placeholder:text-stone-400 focus:outline-none"
              />
            </label>
            <span aria-hidden className="mx-4 h-px bg-stone-200 sm:mx-0 sm:my-2.5 sm:h-auto sm:w-px" />
            <label className="flex items-center gap-2.5 px-4 sm:w-52">
              <PinIcon className="size-5 text-stone-400" />
              <input
                value={city}
                onChange={(e) => setParam('city', e.target.value)}
                placeholder={t('events.city')}
                aria-label={t('events.city')}
                className="h-12 w-full bg-transparent placeholder:text-stone-400 focus:outline-none"
              />
            </label>
          </div>
        </div>
        {/* Floating orbs, the site's only colour besides the covers. */}
        <div aria-hidden className="relative hidden h-[340px] lg:block">
          <Orb category="concert" className="absolute right-0 top-2 size-56 animate-float" />
          <Orb category="meetup" className="absolute bottom-0 left-6 size-40 animate-float [animation-delay:-2.5s] [animation-duration:8.5s]" />
          <Orb category="festival" className="absolute left-16 top-6 size-20 animate-float [animation-delay:-4s] [animation-duration:6s]" />
          <Orb category="education" className="absolute bottom-8 right-10 size-14 animate-float [animation-delay:-1s] [animation-duration:9s]" />
        </div>
      </section>

      <CategoryChips value={category} onChange={(c) => setParam('category', c)} />

      {featured && <FeaturedBanner event={featured} />}

      <section className="space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-2xl font-semibold tracking-tight">{t('events.title')}</h2>
          {data && <span className="text-sm text-stone-500 tabular-nums">{data.total}</span>}
        </div>
        {error ? (
          <ErrorBox error={error} onRetry={reload} />
        ) : isLoading && !shown ? (
          <GridSkeleton />
        ) : (isLoading ? shown! : items).length === 0 ? (
          <div className="flex flex-col items-center gap-4 rounded-3xl bg-white py-16 text-stone-500 ring-1 ring-stone-200">
            <Orb category="all" className="size-16" />
            <p>{t('events.empty')}</p>
          </div>
        ) : (
          <>
            <ul
              aria-busy={isLoading}
              className={`grid gap-x-5 gap-y-8 transition-opacity duration-200 sm:grid-cols-2 lg:grid-cols-3 ${isLoading ? 'opacity-50' : ''}`}
            >
              {(isLoading ? shown! : items).map((e, i) => (
                // New cards rise in a 40 ms stagger; cards already on screen stay put.
                <li key={e.id} className="animate-rise" style={{ animationDelay: `${Math.min(i % PAGE, 8) * 40}ms` }}>
                  <EventCard event={e} />
                </li>
              ))}
            </ul>
            {isLoading && (
              <p role="status" className="sr-only">
                {t('common.loading')}
              </p>
            )}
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
    </div>
  )
}

function CategoryChips({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const { t } = useI18n()
  const chip = (active: boolean) =>
    `inline-flex h-10 shrink-0 items-center gap-2 rounded-full pl-2 pr-4 text-sm font-medium ring-1 ring-inset transition-[background-color,color,box-shadow,scale] duration-150 ease-out active:scale-[0.97] ${
      active ? 'bg-stone-950 text-white ring-stone-950' : 'bg-white text-stone-700 ring-stone-200 hover:text-stone-950 hover:ring-stone-300'
    }`
  const options: (EventCategory | '')[] = ['', ...CATEGORIES]
  return (
    <div role="group" aria-label={t('events.categories')} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-6 sm:px-6">
      {options.map((c) => (
        <button key={c || 'all'} type="button" aria-pressed={value === c} onClick={() => onChange(c)} className={chip(value === c)}>
          <Orb category={c || 'all'} className="size-6" />
          {c ? t(`category.${c}`) : t('events.all')}
        </button>
      ))}
    </div>
  )
}

// The next event, as a big banner (Ticketon and Ticketmaster lead with one).
function FeaturedBanner({ event: e }: { event: EventSummary }) {
  const { t, dateTime } = useI18n()
  return (
    <Link
      to={`/events/${e.id}`}
      className="group relative isolate flex min-h-[360px] overflow-hidden rounded-[28px] bg-stone-950 text-white sm:min-h-[420px]"
    >
      {e.cover_image_url ? (
        <>
          <img
            src={e.cover_image_url}
            alt=""
            className="absolute inset-0 -z-10 size-full object-cover transition-[scale] duration-500 ease-out group-hover-fine:scale-[1.03]"
          />
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-stone-950/90 via-stone-950/40 to-transparent sm:bg-gradient-to-r sm:from-stone-950/90 sm:via-stone-950/50" />
        </>
      ) : (
        <Orb
          category={e.category}
          className="absolute -right-16 top-1/2 -z-10 size-[440px] -translate-y-1/2 transition-[scale] duration-500 ease-out group-hover-fine:scale-[1.03] sm:right-10"
        />
      )}
      <div className="flex max-w-xl flex-col justify-end gap-4 p-6 sm:p-10">
        <span className="w-fit rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur">
          {t('events.featured')} · {t(`category.${e.category}`)}
        </span>
        <h2 className="text-3xl font-semibold tracking-[-0.03em] sm:text-5xl">{e.title}</h2>
        <p className="text-white/75">
          {dateTime(e.starts_at, e.timezone)} · {e.venue_name}, {e.venue_city}
        </p>
        <span className="inline-flex h-11 w-fit items-center gap-2 rounded-full bg-white px-5 font-medium text-stone-950 transition-[scale] duration-150 ease-out group-active:scale-[0.97]">
          {t('event.register')}
          <ArrowRightIcon className="size-4 transition-transform duration-200 ease-out group-hover-fine:translate-x-0.5" />
        </span>
      </div>
    </Link>
  )
}

function GridSkeleton() {
  const { t } = useI18n()
  return (
    <div className="animate-appear">
      <p role="status" className="sr-only">
        {t('common.loading')}
      </p>
      <div aria-hidden className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-3">
            <div className="aspect-[4/3] animate-pulse rounded-2xl bg-stone-200/70" />
            <div className="h-4 w-2/3 animate-pulse rounded-full bg-stone-200/70" />
            <div className="h-3 w-1/2 animate-pulse rounded-full bg-stone-200/70" />
          </div>
        ))}
      </div>
    </div>
  )
}

// A poster card shaped like a ticket: cover on top, a tear line, details below.
function EventCard({ event: e }: { event: EventSummary }) {
  const { t, time, dayMonth } = useI18n()
  const { day, month } = dayMonth(e.starts_at, e.timezone)
  return (
    <Link
      to={`/events/${e.id}`}
      className="group flex h-full flex-col rounded-2xl [filter:drop-shadow(0_0_0.75px_rgb(0_0_0/0.22))_drop-shadow(0_8px_18px_rgb(0_0_0/0.06))]"
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-t-2xl notch-b">
        <Cover event={e} className="transition-[scale] duration-300 ease-out group-hover-fine:scale-[1.04]" />
        <span className="absolute left-3 top-3 flex w-12 flex-col items-center rounded-xl bg-white/95 py-1.5 shadow-sm backdrop-blur">
          <span className="text-lg font-semibold leading-none tabular-nums">{day}</span>
          <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-stone-500">{month}</span>
        </span>
        {e.phase === 'active' && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-medium text-white">
            <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-white" />
            {t('phase.active')}
          </span>
        )}
      </div>
      <div className="relative flex flex-1 flex-col rounded-b-2xl bg-white px-4 pb-4 pt-4 notch-t">
        <span aria-hidden className="absolute inset-x-4 top-0 border-t border-dashed border-stone-300" />
        <span className="text-xs font-medium uppercase tracking-wider text-stone-500">{t(`category.${e.category}`)}</span>
        <h3 className="mt-1 text-[17px] font-semibold leading-snug tracking-tight">{e.title}</h3>
        <p className="mt-auto flex items-center gap-1.5 pt-3 text-sm text-stone-600">
          <PinIcon className="size-4 text-stone-400" />
          <span className="truncate">
            {e.venue_name}, {e.venue_city}
          </span>
          <span className="ml-auto shrink-0 tabular-nums text-stone-500">{time(e.starts_at, e.timezone)}</span>
        </p>
      </div>
    </Link>
  )
}
