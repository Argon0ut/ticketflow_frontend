import { useEffect, useState, type FormEvent } from 'react'

import { api, downloadBlob, type Campaign, type CampaignIn } from '../../api/client'
import { Badge, Checkbox, Empty, Select } from '../../components/kit'
import { Button, Card, ErrorBox, Field, Notice, Spinner } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import type { MessageKey } from '../../i18n/dictionaries'
import { optionalZonedToIso } from '../../lib/datetime'
import { copyText } from '../../lib/nativeApp'
import { firstOrderError } from '../../lib/validate'
import { useManagedEvent } from './eventContext'

// Promo codes with Campaign QR codes (SRS 4.14). The server validates every
// redemption; this screen only configures campaigns and shows their results.
export function CampaignsTab() {
  const { t } = useI18n()
  const { event } = useManagedEvent()
  const { data, error, reload, setData } = useLoad(() => api.campaigns(event.id), event.id)

  const replace = (c: Campaign) => {
    setData((d) => d.map((x) => (x.id === c.id ? c : x)))
  }

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <Spinner />

  return (
    <div className="space-y-5">
      {data.length === 0 ? (
        <Empty>{t('org.promo.none')}</Empty>
      ) : (
        <ul className="space-y-4">
          {data.map((c) => (
            <li key={c.id}>
              <CampaignCard campaign={c} onChange={replace} />
            </li>
          ))}
        </ul>
      )}
      <Card className="space-y-3">
        <h2 className="font-semibold">{t('org.promo.create')}</h2>
        <CampaignForm onCreated={(c) => setData([c, ...data])} />
      </Card>
    </div>
  )
}

function CampaignCard({ campaign: c, onChange }: { campaign: Campaign; onChange: (c: Campaign) => void }) {
  const { t, money, dateTime } = useI18n()
  const { event } = useManagedEvent()
  const [qr, setQr] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [copied, setCopied] = useState(false)

  // The QR endpoints need the organizer's token, so load them as blobs.
  useEffect(() => {
    let url: string | null = null
    let cancelled = false
    api.campaignQrBlob(event.id, c.id, 'svg').then(
      (blob) => {
        if (cancelled) return
        url = URL.createObjectURL(blob)
        setQr(url)
      },
      () => {},
    )
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [event.id, c.id])

  const run = async (fn: () => Promise<void>) => {
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e)
    }
  }

  const discount = c.discount_type === 'percent' ? `${c.discount_value}%` : money(c.discount_value)
  const s = c.stats

  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row">
        {qr ? (
          <img src={qr} alt={`QR ${c.code}`} className="size-36 shrink-0 rounded-lg border border-sky-200" />
        ) : (
          <div className="size-36 shrink-0 animate-pulse rounded-lg bg-stone-100" aria-hidden />
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{c.name}</p>
            <code className="rounded bg-stone-100 px-2 py-0.5 text-sm font-semibold">{c.code}</code>
            <Badge tone={c.is_active ? 'success' : 'neutral'}>{c.is_active ? t('org.promo.active') : t('org.promo.inactive')}</Badge>
          </div>
          <p className="text-sm text-stone-600">
            {t('event.discount')}: {discount}
            {c.max_redemptions !== null && ` · ${t('org.promo.limit')}: ${c.max_redemptions}`}
            {c.valid_until && ` · ${t('org.promo.until')} ${dateTime(c.valid_until, event.timezone)}`}
          </p>
          <div className="flex gap-2">
            <input readOnly value={c.link} className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-stone-50 px-2 py-1.5 text-xs" />
            <Button
              variant="secondary"
              className="min-h-8 px-3 text-sm"
              onClick={async () => {
                await copyText(c.link)
                setCopied(true)
              }}
            >
              {copied ? '✓' : t('org.copy')}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              className="min-h-9 px-3 text-sm"
              onClick={() => run(async () => downloadBlob(await api.campaignQrBlob(event.id, c.id, 'png'), `campaign-${c.code}.png`))}
            >
              ⬇ PNG
            </Button>
            <Button
              variant="secondary"
              className="min-h-9 px-3 text-sm"
              onClick={() => run(async () => onChange(await api.updateCampaign(event.id, c.id, { is_active: !c.is_active })))}
            >
              {c.is_active ? t('org.promo.disable') : t('org.promo.enable')}
            </Button>
          </div>
        </div>
      </div>
      {error !== null && <ErrorBox error={error} />}
      {/* Exact results from BiletFlow orders (SRS 4.14). */}
      <dl className="grid grid-cols-3 gap-2 text-center text-sm sm:grid-cols-6">
        {(
          [
            ['org.promo.redemptions', s.redemptions],
            ['org.tab.orders', s.orders],
            ['org.tt.sold', s.tickets_sold],
            ['org.revenue.gross', money(s.gross_revenue)],
            ['event.discount', money(s.discount_amount)],
            ['org.revenue.net', money(s.net_revenue)],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded-lg bg-stone-50 p-2">
            <dd className="font-semibold tabular-nums">{value}</dd>
            <dt className="text-xs text-stone-500">{t(label)}</dt>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function CampaignForm({ onCreated }: { onCreated: (c: Campaign) => void }) {
  const { t } = useI18n()
  const { event } = useManagedEvent()
  const empty = { name: '', code: '', discount_type: 'percent' as CampaignIn['discount_type'], discount_value: '10', max_redemptions: '', valid_from: '', valid_until: '' }
  const [form, setForm] = useState(empty)
  const [typeIds, setTypeIds] = useState<string[]>([])
  const [error, setError] = useState<unknown>(null)
  const [invalid, setInvalid] = useState<MessageKey | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const bad = firstOrderError([[form.valid_from, form.valid_until, 'org.validate.promoOrder']])
    setInvalid(bad)
    if (bad) return
    setBusy(true)
    setError(null)
    try {
      onCreated(
        await api.createCampaign(event.id, {
          name: form.name,
          code: form.code.trim() || null,
          discount_type: form.discount_type,
          discount_value: Number(form.discount_value),
          max_redemptions: form.max_redemptions ? Number(form.max_redemptions) : null,
          valid_from: optionalZonedToIso(form.valid_from, event.timezone),
          valid_until: optionalZonedToIso(form.valid_until, event.timezone),
          ticket_type_ids: typeIds,
        }),
      )
      setForm(empty)
      setTypeIds([])
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('org.promo.name')} required value={form.name} onChange={set('name')} />
        <Field
          label={`${t('event.promo')} (${t('org.promo.codeAuto')})`}
          pattern="[A-Za-z0-9_\-]{3,32}"
          value={form.code}
          onChange={set('code')}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Select label={t('org.promo.type')} value={form.discount_type} onChange={set('discount_type')}>
          <option value="percent">{t('org.promo.percent')}</option>
          <option value="fixed">{t('org.promo.fixed')}</option>
        </Select>
        <Field label={t('org.promo.value')} type="number" min={1} max={form.discount_type === 'percent' ? 100 : undefined} required value={form.discount_value} onChange={set('discount_value')} />
        <Field label={`${t('org.promo.limit')} (${t('common.optional')})`} type="number" min={1} value={form.max_redemptions} onChange={set('max_redemptions')} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`${t('org.promo.from')} (${t('common.optional')})`} type="datetime-local" value={form.valid_from} onChange={set('valid_from')} />
        <Field label={`${t('org.promo.until')} (${t('common.optional')})`} type="datetime-local" value={form.valid_until} onChange={set('valid_until')} />
      </div>
      {event.ticket_types.length > 1 && (
        <fieldset className="space-y-1">
          <legend className="text-sm text-stone-600">{t('org.promo.appliesTo')}</legend>
          <div className="flex flex-wrap gap-4">
            {event.ticket_types.map((tt) => (
              <Checkbox
                key={tt.id}
                label={tt.name}
                checked={typeIds.includes(tt.id)}
                onChange={(v) => setTypeIds(v ? [...typeIds, tt.id] : typeIds.filter((x) => x !== tt.id))}
              />
            ))}
          </div>
        </fieldset>
      )}
      {invalid && <Notice tone="warning">{t(invalid)}</Notice>}
      {error !== null && <ErrorBox error={error} />}
      <Button type="submit" disabled={busy}>
        {t('org.promo.create')}
      </Button>
    </form>
  )
}
