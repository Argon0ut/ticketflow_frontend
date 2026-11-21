import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'

import { api, ApiError, type OrderIn, type OrderPreview, type Promo, type PublicEvent } from '../api/client'
import { useAuth } from '../auth/context'
import { ConfirmAction } from '../components/kit'
import { Button, ButtonLink, Card, ErrorBox, Notice, PageTitle, Spinner } from '../components/ui'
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
    <article className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div>
        <Link to="/" className="text-sm text-indigo-700 hover:underline">
          ← {t('event.back')}
        </Link>
        {event.cover_image_url && (
          <img src={event.cover_image_url} alt="" className="mt-4 aspect-[16/9] w-full rounded-2xl object-cover" />
        )}
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-indigo-600">
          {t(`category.${event.category}`)}
        </p>
        <PageTitle title={event.title} />
        <h1 className="mt-1 text-3xl font-bold">{event.title}</h1>
        {event.phase === 'active' && (
          <p className="mt-2 inline-block rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">
            ● {t('phase.active')}
          </p>
        )}
        <ul className="mt-4 space-y-1 text-slate-700">
          <li>🗓 {dateTime(event.starts_at, event.timezone)}</li>
          <li>
            📍 {event.venue_name}, {event.venue_address}, {event.venue_city}
          </li>
          <li className="text-sm text-slate-500">{t('event.organizer', { name: event.organizer.display_name })}</li>
        </ul>
        <p className="mt-6 whitespace-pre-line leading-relaxed text-slate-700">{event.description}</p>
        {event.refund_policy && (
          <section className="mt-6">
            <h2 className="font-bold">{t('event.refundPolicy')}</h2>
            <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{event.refund_policy}</p>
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

      <Card className="h-fit space-y-5">
        <h2 className="text-lg font-bold">{t('event.tickets')}</h2>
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
              <li key={tt.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
                <div className="mr-auto">
                  <p className="font-semibold">{tt.name}</p>
                  <p className="text-sm text-slate-600">
                    {tt.price === 0 ? t('event.free') : money(tt.price, tt.currency)}
                    {' · '}
                    {tt.sold_out ? t('event.soldOut') : !tt.on_sale ? t('event.notOnSale') : t('event.left', { n: tt.available })}
                  </p>
                  {tt.description && <p className="text-xs text-slate-500">{tt.description}</p>}
                  <p className="text-xs text-slate-400">{t('event.max', { n: tt.max_per_order })}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={disabled || n === 0}
                    onClick={() => set(n - 1)}
                    aria-label={`− ${tt.name}`}
                    className="size-9 rounded-lg border border-slate-300 text-lg disabled:opacity-30"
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
                    className="size-9 rounded-lg border border-slate-300 text-lg disabled:opacity-30"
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
                className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 uppercase focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
              />
              <Button type="submit" variant="secondary" disabled={!promoInput.trim()}>
                {t('event.promoApply')}
              </Button>
            </form>
          )
        )}
        {promoError !== null && <ErrorBox error={promoError} />}

        {shownPreview && (
          <dl className="space-y-1 border-t border-slate-200 pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">{t('event.subtotal')}</dt>
              <dd className="tabular-nums">{money(shownPreview.subtotal, shownPreview.currency)}</dd>
            </div>
            {shownPreview.discount_total > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>{t('event.discount')}</dt>
                <dd className="tabular-nums">−{money(shownPreview.discount_total, shownPreview.currency)}</dd>
              </div>
            )}
            <div className="flex justify-between text-lg font-bold">
              <dt>{t('event.total')}</dt>
              <dd className="tabular-nums">{money(shownPreview.total, shownPreview.currency)}</dd>
            </div>
          </dl>
        )}

        {submitError !== null && <ErrorBox error={submitError} />}
        <Button className="w-full" disabled={closed || count === 0 || submitting} onClick={submit}>
          {count === 0
            ? t('event.pickTickets')
            : !user
              ? t('event.loginToRegister')
              : needsPayment
                ? t('event.checkout')
                : t('event.register')}
        </Button>
        {needsPayment && (
          <p className="text-xs text-slate-500">
            {t('event.holdNote')} {t('pay.demo')}
          </p>
        )}
      </Card>
    </article>
  )
}
