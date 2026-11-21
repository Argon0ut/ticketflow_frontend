import { useState, type FormEvent } from 'react'

import type { MessageKey } from '../../i18n/dictionaries'
import type { EventCategory, EventIn, OrganizerEvent, Visibility } from '../../api/client'
import { Select, TextArea } from '../../components/kit'
import { Button, ErrorBox, Field, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/context'
import { isoToZoned, optionalIsoToZoned, optionalZonedToIso, zonedToIso } from '../../lib/datetime'
import { firstOrderError } from '../../lib/validate'
import { CATEGORIES } from './eventLabels'

const VISIBILITIES: Visibility[] = ['public', 'unlisted', 'private']
const TIMEZONES = ['Asia/Almaty', 'Asia/Aqtobe', 'Asia/Aqtau', 'Asia/Atyrau', 'Asia/Oral', 'Asia/Qostanay', 'Asia/Qyzylorda']

// Create and edit form. Times are typed as the event's local wall clock.
export function EventForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: OrganizerEvent
  submitLabel: string
  onSubmit: (body: EventIn) => Promise<void>
}) {
  const { t } = useI18n()
  const tz0 = initial?.timezone ?? 'Asia/Almaty'
  const [form, setForm] = useState({
    title: initial?.title ?? '',
    description: initial?.description ?? '',
    category: (initial?.category ?? 'meetup') as EventCategory,
    venue_name: initial?.venue_name ?? '',
    venue_address: initial?.venue_address ?? '',
    venue_city: initial?.venue_city ?? '',
    timezone: tz0,
    starts_at: initial ? isoToZoned(initial.starts_at, tz0) : '',
    ends_at: initial ? isoToZoned(initial.ends_at, tz0) : '',
    visibility: (initial?.visibility ?? 'public') as Visibility,
    registration_opens_at: optionalIsoToZoned(initial?.registration_opens_at, tz0),
    registration_closes_at: optionalIsoToZoned(initial?.registration_closes_at, tz0),
    capacity: initial?.capacity?.toString() ?? '',
    refund_policy: initial?.refund_policy ?? '',
  })
  const [error, setError] = useState<unknown>(null)
  const [invalid, setInvalid] = useState<MessageKey | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    // Registration may close exactly when the event ends, so that check is `>`.
    const closesAfterEnd = form.registration_closes_at && form.ends_at && form.registration_closes_at > form.ends_at
    const bad =
      firstOrderError([
        [form.starts_at, form.ends_at, 'org.validate.eventDates'],
        [form.registration_opens_at, form.registration_closes_at, 'org.validate.regOrder'],
      ]) ?? (closesAfterEnd ? 'org.validate.regAfterEnd' : null)
    setInvalid(bad)
    if (bad) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit({
        title: form.title,
        description: form.description,
        category: form.category,
        venue_name: form.venue_name,
        venue_address: form.venue_address,
        venue_city: form.venue_city,
        timezone: form.timezone,
        starts_at: zonedToIso(form.starts_at, form.timezone),
        ends_at: zonedToIso(form.ends_at, form.timezone),
        visibility: form.visibility,
        registration_opens_at: optionalZonedToIso(form.registration_opens_at, form.timezone),
        registration_closes_at: optionalZonedToIso(form.registration_closes_at, form.timezone),
        capacity: form.capacity ? Number(form.capacity) : null,
        refund_policy: form.refund_policy,
      })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={t('org.event.title')} required maxLength={200} value={form.title} onChange={set('title')} />
      <TextArea label={t('org.event.description')} rows={5} value={form.description} onChange={set('description')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label={t('org.event.category')} value={form.category} onChange={set('category')}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`category.${c}`)}
            </option>
          ))}
        </Select>
        <Select label={t('org.event.visibility')} value={form.visibility} onChange={set('visibility')}>
          {VISIBILITIES.map((v) => (
            <option key={v} value={v}>
              {t(`visibility.${v}`)}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('org.event.venueName')} required value={form.venue_name} onChange={set('venue_name')} />
        <Field label={t('org.event.venueAddress')} required value={form.venue_address} onChange={set('venue_address')} />
        <Field label={t('events.city')} required value={form.venue_city} onChange={set('venue_city')} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('org.event.startsAt')} type="datetime-local" required value={form.starts_at} onChange={set('starts_at')} />
        <Field label={t('org.event.endsAt')} type="datetime-local" required value={form.ends_at} onChange={set('ends_at')} />
        <Select label={t('org.event.timezone')} value={form.timezone} onChange={set('timezone')}>
          {TIMEZONES.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label={`${t('org.event.regOpens')} (${t('common.optional')})`}
          type="datetime-local"
          value={form.registration_opens_at}
          onChange={set('registration_opens_at')}
        />
        <Field
          label={`${t('org.event.regCloses')} (${t('common.optional')})`}
          type="datetime-local"
          value={form.registration_closes_at}
          onChange={set('registration_closes_at')}
        />
        <Field
          label={`${t('org.event.capacity')} (${t('common.optional')})`}
          type="number"
          min={1}
          value={form.capacity}
          onChange={set('capacity')}
        />
      </div>
      <div>
        <TextArea
          label={`${t('org.event.refundPolicy')} (${t('common.optional')})`}
          rows={3}
          maxLength={5000}
          value={form.refund_policy}
          onChange={set('refund_policy')}
        />
        <p className="text-xs text-slate-500">{t('org.event.refundPolicyHint')}</p>
      </div>
      {invalid && <Notice tone="warning">{t(invalid)}</Notice>}
      {error !== null && <ErrorBox error={error} />}
      <Button type="submit" disabled={busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
