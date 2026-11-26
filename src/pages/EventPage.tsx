import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'

import { api, ApiError, type OrderIn, type OrderPreview, type Promo, type PublicEvent } from '../api/client'
import { useAuth } from '../auth/context'
import { Cover } from '../components/art'
import { ArrowLeftIcon, CalendarIcon, PinIcon, UserIcon } from '../components/icons'
import { ConfirmAction } from '../components/kit'
import { Button, ButtonLink, Card, ErrorBox, INPUT, Notice, PageTitle, Spinner } from '../components/ui'
import { useLoad } from '../hooks/useLoad'
import { useI18n } from '../i18n/context'

// A promo applied either by typing a code or by opening a Campaign QR link
// (`?c=<token>`). The server validates both and computes every discount.
type AppliedPromo = { promo: Promo; code?: string; campaignToken?: string }

export function EventPage() {
  const { eventId = '' } = useParams()
  const [params] = useSearchParams()
  const accessKey = params.get('key') // unlisted/private events
  const campaignToken = params.get('c')
  const { data: event, error, reload } = useLoad(() => api.event(eventId, accessKey), `${eventId}:${accessKey}`)

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!event) return <Spinner />
  return <EventView key={`${event.id}:${campaignToken}`} event={event} accessKey={accessKey} campaignToken={campaignToken} />
}

function EventView({
  event,
  accessKey,
  campaignToken,
}: {
  event: PublicEvent
  accessKey: string | null
  campaignToken: string | null
}) {
  const { t, money, dateTime } = useI18n()
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [qty, setQty] = useState<Record<string, number>>({})
  const [applied, setApplied] = useState<AppliedPromo | null>(null)
  const [promoInput, setPromoInput] = useState('')
  const [promoError, setPromoError] = useState<unknown>(null)
  const [preview, setPreview] = useState<{ key: string; value: OrderPreview } | null>(null)
  const [submitError, setSubmitError] = useState<unknown>(null)
  const [submitting, setSubmitting] = useState(false)
  const [reported, setReported] = useState(false)

  // Campaign QR link: apply its promo automatically after server validation.
  // `touchedPromo` stops a slow campaign response from overwriting a promo the
  // user applied or removed in the meantime.
  const touchedPromo = useRef(false)
  useEffect(() => {
    if (!campaignToken) return
    let cancelled = false
    api.promo(event.id, { c: campaignToken, key: accessKey }).then(
      (promo) => !cancelled && !touchedPromo.current && setApplied({ promo, campaignToken }),
      (e: unknown) => !cancelled && !touchedPromo.current && setPromoError(e),
    )
    return () => {
      cancelled = true
    }
  }, [event.id, campaignToken, accessKey])

  const items = Object.entries(qty)
    .filter(([, n]) => n > 0)
    .map(([ticket_type_id, quantity]) => ({ ticket_type_id, quantity }))
  const count = items.reduce((a, i) => a + i.quantity, 0)
  const orderBody: OrderIn = {
    items,
    promo_code: applied?.code ?? null,
    campaign_token: applied?.campaignToken ?? null,
    key: accessKey,
  }
  const bodyKey = JSON.stringify(orderBody)

  // Server-side totals for the current selection (discounts are never computed
  // here). The preview endpoint requires a signed-in user.
  const signedIn = user !== null
  useEffect(() => {
    if (count === 0 || !signedIn) return
    let cancelled = false
    const id = setTimeout(() => {
      api.previewOrder(event.id, JSON.parse(bodyKey) as OrderIn).then(
        (p) => !cancelled && (setPreview({ key: bodyKey, value: p }), setSubmitError(null)),
        (e: unknown) => {
          if (cancelled) return
          setPreview(null)
          if (e instanceof ApiError && e.code.startsWith('promo_')) {
            // The server no longer accepts the applied promo: drop it.
            setApplied(null)
            setPromoError(e)
          } else setSubmitError(e)
        },
      )
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(id)
    }
  }, [event.id, bodyKey, count, signedIn])

  const applyCode = async (e: FormEvent) => {
    e.preventDefault()
    const code = promoInput.trim()
    if (!code) return
    setPromoError(null)
    touchedPromo.current = true
    try {
      setApplied({ promo: await api.promo(event.id, { code, key: accessKey }), code })
      setPromoInput('')
    } catch (err) {
      setPromoError(err)
    }
  }

  const submit = async () => {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`)
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    try {
      const order = await api.createOrder(event.id, orderBody)
      navigate(`/orders/${order.id}`, { replace: true })
    } catch (err) {
      setSubmitError(err)
      setSubmitting(false)
    }
  }

  // A stale preview from an earlier selection is not shown.
  const shownPreview = count > 0 && signedIn && preview?.key === bodyKey ? preview.value : null
  const types = event.ticket_types
  const closed = !event.on_sale || event.phase === 'cancelled'
  const paidNotOpen = !closed && !event.paid_sales_open && types.some((tt) => tt.price > 0)
  // Paid orders go through the (simulated) payment step on the order page.
  const needsPayment = (shownPreview?.total ?? 0) > 0

  return (
    <article className="grid gap-x-10 gap-y-8 lg:grid-cols-[1fr_380px]">
      <div className="lg:col-span-2">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition-colors hover:text-stone-950">
          <ArrowLeftIcon /> {t('event.back')}
        </Link>
        <div className="mt-4 aspect-[16/9] animate-fade overflow-hidden rounded-[28px] bg-stone-100 sm:aspect-[21/8]">
          <Cover event={event} orbClassName="w-[34%] sm:w-[22%]" />
        </div>
      </div>
      <div className="animate-rise">
        <p className="text-xs font-medium uppercase tracking-wider text-stone-500">{t(`category.${event.category}`)}</p>
        <PageTitle title={event.title} />
        <h1 className="mt-2 text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">{event.title}</h1>
        {event.phase === 'active' && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3 py-1 text-sm font-medium text-white">
            <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-white" /> {t('phase.active')}
          </p>
        )}
        <ul className="mt-6 divide-y divide-stone-200 rounded-2xl bg-white ring-1 ring-stone-200">
          <li className="flex items-center gap-3 px-4 py-3">
            <CalendarIcon className="size-5 text-stone-400" />
            {dateTime(event.starts_at, event.timezone)}
          </li>
          <li className="flex items-center gap-3 px-4 py-3">
            <PinIcon className="size-5 text-stone-400" />
            <span>
              {event.venue_name}, {event.venue_address}, {event.venue_city}
            </span>
          </li>
          <li className="flex items-center gap-3 px-4 py-3 text-sm text-stone-600">
            <UserIcon className="size-5 text-stone-400" />
            {t('event.organizer', { name: event.organizer.display_name })}
          </li>
        </ul>
        <p className="mt-8 max-w-prose whitespace-pre-line text-[17px] leading-relaxed text-stone-700">{event.description}</p>
        {event.refund_policy && (
          <section className="mt-8 max-w-prose">
            <h2 className="font-semibold">{t('event.refundPolicy')}</h2>
            <p className="mt-1 whitespace-pre-line text-sm text-stone-600">{event.refund_policy}</p>
          </section>
        )}
        {user && (
          <div className="mt-6 flex flex-wrap gap-2">
            <ButtonLink
              variant="secondary"
              to={`/support/new?event_id=${event.id}${accessKey ? `&key=${encodeURIComponent(accessKey)}` : ''}`}
            >
              {t('support.askOrganizer')}
            </ButtonLink>
            <ConfirmAction
              label={t('report.button')}
              title={t('report.title')}
              description={t('report.body')}
              reasonLabel={t('org.reason')}
              reasonRequired
              variant="secondary"
              onConfirm={async (reason) => {
                await api.reportEvent(event.id, reason, accessKey)
                setReported(true)
              }}
            />
          </div>
        )}
        {reported && (
          <div className="mt-3">
            <Notice tone="success">{t('report.sent')}</Notice>
          </div>
        )}
      </div>

      {/* On phones the ticket panel comes right after the title, on wide screens it sticks beside the text. */}
      <Card className="order-first h-fit animate-rise space-y-5 rounded-3xl [animation-delay:60ms] lg:sticky lg:top-24 lg:order-none lg:p-6">
        <h2 className="text-lg font-semibold tracking-tight">{t('event.tickets')}</h2>
        {event.phase === 'cancelled' ? (
          <Notice tone="warning">{t('event.cancelled')}</Notice>
        ) : (
          closed && <Notice tone="warning">{t('event.closed')}</Notice>
        )}
        {paidNotOpen && <Notice>{t('event.paidNotOpen')}</Notice>}

        <ul className="space-y-3">
          {types.map((tt) => {
            const n = qty[tt.id] ?? 0
            const limit = Math.min(tt.available, tt.max_per_order)
            const disabled = closed || !tt.on_sale || tt.sold_out || (tt.price > 0 && !event.paid_sales_open)
            const set = (v: number) => setQty({ ...qty, [tt.id]: Math.max(0, Math.min(limit, v)) })
            return (
              <li key={tt.id} className="flex items-center gap-3 rounded-2xl p-3 ring-1 ring-stone-200 ring-inset">
                <div className="mr-auto">
                  <p className="font-medium">{tt.name}</p>
                  <p className="text-sm text-stone-600">
                    {tt.price === 0 ? t('event.free') : money(tt.price, tt.currency)}
                    {' · '}
                    {tt.sold_out ? t('event.soldOut') : !tt.on_sale ? t('event.notOnSale') : t('event.left', { n: tt.available })}
                  </p>
                  {tt.description && <p className="text-xs text-stone-500">{tt.description}</p>}
                  <p className="text-xs text-stone-400">{t('event.max', { n: tt.max_per_order })}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={disabled || n === 0}
                    onClick={() => set(n - 1)}
                    aria-label={`− ${tt.name}`}
                    className="inline-flex size-9 items-center justify-center rounded-full bg-stone-100 text-lg transition-[background-color,scale] duration-150 ease-out hover:bg-stone-200 active:scale-[0.92] disabled:opacity-30 disabled:active:scale-100"
                  >
                    −
                  </button>
                  <span className="w-5 text-center font-semibold tabular-nums" aria-live="polite">
                    {n}
                  </span>
                  <button
                    type="button"
                    disabled={disabled || n >= limit}
                    onClick={() => set(n + 1)}
                    aria-label={`+ ${tt.name}`}
                    className="inline-flex size-9 items-center justify-center rounded-full bg-stone-100 text-lg transition-[background-color,scale] duration-150 ease-out hover:bg-stone-200 active:scale-[0.92] disabled:opacity-30 disabled:active:scale-100"
                  >
                    +
                  </button>
                </div>
              </li>
            )
          })}
        </ul>

        {applied ? (
          <Notice tone="success">
            <div className="flex items-center justify-between gap-3">
              <span>{t('event.promoApplied', { code: applied.promo.code })}</span>
              <button type="button" onClick={() => {
                  touchedPromo.current = true
                  setApplied(null)
                }} className="text-sm font-semibold underline">
                {t('event.promoRemove')}
              </button>
            </div>
          </Notice>
        ) : (
          !closed && (
            <form onSubmit={applyCode} className="flex gap-2">
              <input
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value)}
                placeholder={t('event.promo')}
                aria-label={t('event.promo')}
                className={`min-w-0 flex-1 uppercase ${INPUT}`}
              />
              <Button type="submit" variant="secondary" disabled={!promoInput.trim()}>
                {t('event.promoApply')}
              </Button>
            </form>
          )
        )}
        {promoError !== null && <ErrorBox error={promoError} />}

        {shownPreview && (
          <dl className="space-y-1 border-t border-stone-200 pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-stone-600">{t('event.subtotal')}</dt>
              <dd className="tabular-nums">{money(shownPreview.subtotal, shownPreview.currency)}</dd>
            </div>
            {shownPreview.discount_total > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>{t('event.discount')}</dt>
                <dd className="tabular-nums">−{money(shownPreview.discount_total, shownPreview.currency)}</dd>
              </div>
            )}
            <div className="flex justify-between pt-1 text-lg font-semibold">
              <dt>{t('event.total')}</dt>
              <dd className="tabular-nums">{money(shownPreview.total, shownPreview.currency)}</dd>
            </div>
          </dl>
        )}

        {submitError !== null && <ErrorBox error={submitError} />}
        <Button className="min-h-12 w-full" disabled={closed || count === 0 || submitting} onClick={submit}>
          {count === 0
            ? t('event.pickTickets')
            : !user
              ? t('event.loginToRegister')
              : needsPayment
                ? t('event.checkout')
                : t('event.register')}
        </Button>
        {needsPayment && (
          <p className="text-xs text-stone-500">
            {t('event.holdNote')} {t('pay.demo')}
          </p>
        )}
      </Card>
    </article>
  )
}
