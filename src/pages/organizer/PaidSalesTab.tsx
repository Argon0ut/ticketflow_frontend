import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'

import { api, type PaidSales, type PaidSalesStatus, type SimulatedOutcome } from '../../api/client'
import { Badge, Checkbox, type Tone } from '../../components/kit'
import { Button, Card, ErrorBox, Notice, Spinner } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import { useManagedEvent } from './eventContext'

const STATUS_TONE: Record<PaidSalesStatus, Tone> = { not_activated: 'neutral', active: 'success', suspended: 'danger' }

type ChecklistItem = keyof PaidSales['checklist']
const CHECKLIST: ChecklistItem[] = ['paid_ticket_type', 'identity_verified', 'payout_account', 'terms_accepted', 'fee_paid']

// Paid sales activation for one event (SRS 4.5). Free events never need it;
// the activation fee is a simulated payment like checkout.
export function PaidSalesTab() {
  const { t, money, dateTime } = useI18n()
  const { event, reload: reloadEvent } = useManagedEvent()
  const { data, error, reload, setData } = useLoad(() => api.paidSales(event.id), event.id)
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<unknown>(null)

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <Spinner />

  const activate = async (outcome: SimulatedOutcome) => {
    setBusy(true)
    setActionError(null)
    try {
      setData(await api.activatePaidSales(event.id, outcome, accepted))
      reloadEvent()
    } catch (e) {
      setActionError(e)
    } finally {
      setBusy(false)
    }
  }

  const { checklist } = data
  const fee = money(data.fee_amount, data.currency)
  const ready = checklist.paid_ticket_type && checklist.identity_verified && checklist.payout_account
  const editable = event.status !== 'cancelled' && event.phase !== 'completed'
  const fixLinks: Partial<Record<ChecklistItem, ReactNode>> = {
    paid_ticket_type: <Link to={`/organizer/events/${event.id}/tickets`}>{t('paid.addPaidType')}</Link>,
    identity_verified: <Link to="/organizer/profile">{t('paid.openProfile')}</Link>,
    payout_account: <Link to="/organizer/profile">{t('paid.addPayout')}</Link>,
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">{t('org.tab.paidSales')}</h2>
        <Badge tone={STATUS_TONE[data.status]}>{t(`paidStatus.${data.status}`)}</Badge>
      </div>

      {data.status === 'not_activated' && <p className="text-stone-600">{t('paid.intro')}</p>}
      {data.status === 'suspended' && (
        <Notice tone="warning">{t('paid.suspendedBody', { reason: data.suspended_reason ?? '' })}</Notice>
      )}
      {data.status === 'active' && data.activated_at && (
        <Notice tone="success">
          {t('paid.activeBody', { date: dateTime(data.activated_at, event.timezone) })}
          {data.fee_payment &&
            ` ${t('paid.feeReceipt', { amount: money(data.fee_payment.amount, data.fee_payment.currency), reference: data.fee_payment.reference })}`}
        </Notice>
      )}

      <Card>
        <ul className="space-y-2">
          {CHECKLIST.map((item) => (
            <li key={item} className="flex flex-wrap items-center gap-2">
              <span className={`w-5 text-center font-semibold ${checklist[item] ? 'text-emerald-600' : 'text-stone-400'}`}>
                <span aria-hidden>{checklist[item] ? '✓' : '○'}</span>
                <span className="sr-only">{checklist[item] ? t('paid.done') : t('paid.todo')}</span>
              </span>
              <span className={checklist[item] ? '' : 'text-stone-600'}>{t(`paid.check.${item}`)}</span>
              {!checklist[item] && fixLinks[item] && (
                <span className="text-sm font-semibold text-stone-950 underline decoration-stone-300 underline-offset-4 hover:decoration-stone-950">{fixLinks[item]}</span>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {data.status === 'not_activated' && editable && (
        <Card className="space-y-4">
          <Checkbox label={t('paid.terms')} checked={accepted} onChange={setAccepted} />
          {data.fee_amount > 0 && <p className="font-semibold">{t('paid.fee', { amount: fee })}</p>}
          <Notice>{t('pay.demo')}</Notice>
          {actionError !== null && <ErrorBox error={actionError} />}
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy || !ready || !accepted} onClick={() => activate('approve')}>
              {data.fee_amount > 0 ? t('paid.activate', { amount: fee }) : t('paid.activateFree')}
            </Button>
            {data.fee_amount > 0 && (
              <Button variant="secondary" disabled={busy || !ready || !accepted} onClick={() => activate('decline')}>
                {t('pay.decline')}
              </Button>
            )}
          </div>
          {!event.refund_policy && <p className="text-sm text-stone-500">{t('paid.noRefundPolicy')}</p>}
        </Card>
      )}
    </div>
  )
}
