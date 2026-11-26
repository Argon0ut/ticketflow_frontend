import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { api, type TicketType, type TicketTypeIn } from '../../api/client'
import { Badge, Checkbox, ConfirmAction, Empty, TextArea } from '../../components/kit'
import { Button, Card, ErrorBox, Field, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/context'
import type { MessageKey } from '../../i18n/dictionaries'
import { optionalIsoToZoned, optionalZonedToIso } from '../../lib/datetime'
import { firstOrderError } from '../../lib/validate'
import { useManagedEvent } from './eventContext'

type FormState = {
  name: string
  description: string
  price: string
  quantity: string
  max_per_order: string
  sales_start_at: string
  sales_end_at: string
  is_hidden: boolean
}

function toForm(tt: TicketType | undefined, tz: string): FormState {
  return {
    name: tt?.name ?? '',
    description: tt?.description ?? '',
    price: tt?.price.toString() ?? '0',
    quantity: tt?.quantity.toString() ?? '100',
    max_per_order: tt?.max_per_order.toString() ?? '10',
    sales_start_at: optionalIsoToZoned(tt?.sales_start_at, tz),
    sales_end_at: optionalIsoToZoned(tt?.sales_end_at, tz),
    is_hidden: tt?.is_hidden ?? false,
  }
}

// Price 0 makes a free ticket; paid ones go on sale after paid sales activation.
function TicketTypeForm({ initial, onSubmit, onCancel }: { initial?: TicketType; onSubmit: (b: TicketTypeIn) => Promise<void>; onCancel?: () => void }) {
  const { t } = useI18n()
  const { event } = useManagedEvent()
  const [form, setForm] = useState(() => toForm(initial, event.timezone))
  const [error, setError] = useState<unknown>(null)
  const [invalid, setInvalid] = useState<MessageKey | null>(null)
  const [busy, setBusy] = useState(false)
  // Sold or reserved tickets pin the price and the minimum quantity.
  const held = initial ? initial.sold + initial.reserved : 0
  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const bad =
      firstOrderError([[form.sales_start_at, form.sales_end_at, 'org.validate.salesOrder']]) ??
      (Number(form.max_per_order) > Number(form.quantity) ? 'org.validate.maxPerOrder' : null)
    setInvalid(bad)
    if (bad) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit({
        name: form.name,
        description: form.description || null,
        price: Number(form.price),
        quantity: Number(form.quantity),
        max_per_order: Number(form.max_per_order),
        sales_start_at: optionalZonedToIso(form.sales_start_at, event.timezone),
        sales_end_at: optionalZonedToIso(form.sales_end_at, event.timezone),
        is_hidden: form.is_hidden,
      })
      if (!initial) setForm(toForm(undefined, event.timezone))
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label={t('org.tt.name')} required value={form.name} onChange={set('name')} />
        <Field
          label={t('org.tt.price')}
          hint={held > 0 ? t('org.tt.priceLocked') : t('org.tt.priceHint')}
          type="number"
          min={0}
          max={10_000_000}
          step={1}
          required
          disabled={held > 0}
          value={form.price}
          onChange={set('price')}
        />
        <Field label={t('org.tt.quantity')} type="number" min={Math.max(1, held)} required value={form.quantity} onChange={set('quantity')} />
        <Field label={t('org.tt.maxPerOrder')} type="number" min={1} required value={form.max_per_order} onChange={set('max_per_order')} />
      </div>
      <TextArea label={`${t('org.event.description')} (${t('common.optional')})`} rows={2} value={form.description} onChange={set('description')} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`${t('org.tt.salesStart')} (${t('common.optional')})`} type="datetime-local" value={form.sales_start_at} onChange={set('sales_start_at')} />
        <Field label={`${t('org.tt.salesEnd')} (${t('common.optional')})`} type="datetime-local" value={form.sales_end_at} onChange={set('sales_end_at')} />
      </div>
      <Checkbox label={t('org.tt.hidden')} checked={form.is_hidden} onChange={(v) => setForm({ ...form, is_hidden: v })} />
      {invalid && <Notice tone="warning">{t(invalid)}</Notice>}
      {error !== null && <ErrorBox error={error} />}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {initial ? t('common.save') : t('org.tt.add')}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </form>
  )
}

export function TicketsTab() {
  const { t, money } = useI18n()
  const { event, reload } = useManagedEvent()
  const [editing, setEditing] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const editable = event.status !== 'cancelled' && event.phase !== 'completed'
  const paidWaiting = event.paid_sales_status !== 'active' && event.ticket_types.some((tt) => tt.price > 0)

  const toggleHidden = async (tt: TicketType) => {
    setError(null)
    try {
      await api.updateTicketType(event.id, tt.id, { is_hidden: !tt.is_hidden })
      reload()
    } catch (e) {
      setError(e)
    }
  }

  return (
    <div className="space-y-5">
      {error !== null && <ErrorBox error={error} />}
      {paidWaiting && (
        <Notice tone="warning">
          {t('org.tt.paidInactive')}{' '}
          <Link to={`/organizer/events/${event.id}/paid-sales`} className="font-semibold underline">
            {t('org.tab.paidSales')}
          </Link>
        </Notice>
      )}
      {event.ticket_types.length === 0 ? (
        <Empty>{t('org.tt.none')}</Empty>
      ) : (
        <ul className="space-y-3">
          {event.ticket_types.map((tt) => (
            <li key={tt.id}>
              <Card className="space-y-3">
                {editing === tt.id ? (
                  <TicketTypeForm
                    initial={tt}
                    onCancel={() => setEditing(null)}
                    onSubmit={async (body) => {
                      await api.updateTicketType(event.id, tt.id, body)
                      setEditing(null)
                      reload()
                    }}
                  />
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {tt.name} {tt.is_hidden && <Badge>{t('org.tt.hiddenBadge')}</Badge>}
                        </p>
                        <p className="text-sm text-stone-600">{tt.price === 0 ? t('event.free') : money(tt.price, tt.currency)}</p>
                        {tt.description && <p className="text-sm text-stone-600">{tt.description}</p>}
                        <p className="text-xs text-stone-500">{t('event.max', { n: tt.max_per_order })}</p>
                      </div>
                      {editable && (
                        <div className="flex gap-2">
                          <Button variant="secondary" className="min-h-9 px-3" onClick={() => setEditing(tt.id)}>
                            {t('common.edit')}
                          </Button>
                          {tt.sold + tt.reserved > 0 ? (
                            <Button variant="secondary" className="min-h-9 px-3" onClick={() => toggleHidden(tt)}>
                              {tt.is_hidden ? t('org.tt.show') : t('org.tt.hide')}
                            </Button>
                          ) : (
                            <ConfirmAction
                              label={t('common.delete')}
                              title={t('common.delete')}
                              description={t('org.tt.deleteConfirm', { name: tt.name })}
                              onConfirm={async () => {
                                await api.deleteTicketType(event.id, tt.id)
                                reload()
                              }}
                            />
                          )}
                        </div>
                      )}
                    </div>
                    {/* Available, reserved, sold, refunded and checked-in counts (SRS 4.3). */}
                    <dl className="grid grid-cols-3 gap-2 text-center text-sm sm:grid-cols-7">
                      {(
                        [
                          ['org.tt.quantity', tt.quantity],
                          ['org.tt.available', tt.available],
                          ['org.tt.reserved', tt.reserved],
                          ['org.tt.sold', tt.sold],
                          ['org.checkedIn', tt.checked_in],
                          ['ticket.cancelled', tt.cancelled],
                          ['ticket.refunded', tt.refunded],
                        ] as const
                      ).map(([label, value]) => (
                        <div key={label} className="rounded-lg bg-stone-50 p-2">
                          <dd className="font-semibold tabular-nums">{value}</dd>
                          <dt className="text-xs text-stone-500">{t(label)}</dt>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}

      {editable && (
        <Card className="space-y-3">
          <h2 className="font-semibold">{t('org.tt.add')}</h2>
          <TicketTypeForm
            onSubmit={async (body) => {
              await api.createTicketType(event.id, body)
              reload()
            }}
          />
        </Card>
      )}
    </div>
  )
}
