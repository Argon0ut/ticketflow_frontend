import { useState, type FormEvent } from 'react'

import { api, ApiError, type OrganizerProfile, type OrganizerProfileIn, type PayoutAccountIn } from '../../api/client'
import { useAuth } from '../../auth/context'
import { TextArea } from '../../components/kit'
import { Button, Card, ErrorBox, Field, Notice, Spinner } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'

function ProfileForm({ initial, onSaved }: { initial: Partial<OrganizerProfile>; onSaved: () => Promise<void> }) {
  const { t } = useI18n()
  const { user } = useAuth()
  const [form, setForm] = useState<OrganizerProfileIn>({
    display_name: initial.display_name ?? user?.full_name ?? '',
    contact_email: initial.contact_email ?? user?.email ?? '',
    contact_phone: initial.contact_phone ?? '',
    website: initial.website ?? '',
    description: initial.description ?? '',
  })
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const set = (k: keyof OrganizerProfileIn) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      await api.saveOrganizerProfile({
        ...form,
        contact_phone: form.contact_phone || null,
        website: form.website || null,
        description: form.description || null,
      })
      await onSaved()
      setSaved(true)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label={t('org.profile.displayName')} required value={form.display_name} onChange={set('display_name')} />
      <Field label={t('org.profile.contactEmail')} type="email" required value={form.contact_email} onChange={set('contact_email')} />
      <Field label={`${t('auth.phone')} (${t('common.optional')})`} type="tel" value={form.contact_phone ?? ''} onChange={set('contact_phone')} />
      <Field label={`${t('org.profile.website')} (${t('common.optional')})`} type="url" value={form.website ?? ''} onChange={set('website')} />
      <TextArea label={`${t('org.profile.description')} (${t('common.optional')})`} rows={3} value={form.description ?? ''} onChange={set('description')} />
      {error !== null && <ErrorBox error={error} />}
      {saved && <Notice tone="success">{t('common.saved')}</Notice>}
      <Button type="submit" disabled={busy}>
        {t('common.save')}
      </Button>
    </form>
  )
}

/** Shown to signed-in users without the organizer role. */
export function BecomeOrganizerPage() {
  const { t } = useI18n()
  const { reloadUser } = useAuth()
  return (
    <Card className="mx-auto max-w-xl space-y-4">
      <h1 className="text-3xl font-semibold tracking-tight">{t('org.become.title')}</h1>
      <p className="text-stone-600">{t('org.become.body')}</p>
      <ProfileForm initial={{}} onSaved={reloadUser} />
    </Card>
  )
}

// 404 means "not set up yet", which the forms show as empty.
const orNull = <T,>(p: Promise<T>) =>
  p.catch((e: unknown) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e)))

export function OrganizerProfilePage() {
  const { t } = useI18n()
  const { data, error, isLoading, reload } = useLoad(() => orNull(api.organizerProfile()), 'profile')
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (isLoading) return <Spinner />
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Card className="space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight">{t('org.profile.title')}</h1>
        <ProfileForm initial={data ?? {}} onSaved={async () => reload()} />
      </Card>
      <PayoutAccountCard />
    </div>
  )
}

const EMPTY_PAYOUT: PayoutAccountIn = { legal_name: '', tax_id: '', bank_name: '', iban: '' }

// Payout details for paid sales (SRS 4.1). Only masked values come back from
// the server, so replacing the details means typing them again.
function PayoutAccountCard() {
  const { t, dateTime } = useI18n()
  const { data: account, error, isLoading, reload, setData } = useLoad(() => orNull(api.payoutAccount()), 'payout')
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(EMPTY_PAYOUT)
  const [saveError, setSaveError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof PayoutAccountIn) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (isLoading) return <Spinner />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setSaveError(null)
    try {
      setData(await api.savePayoutAccount(form))
      setForm(EMPTY_PAYOUT)
      setEditing(false)
    } catch (err) {
      setSaveError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">{t('payout.title')}</h2>
      <p className="text-sm text-stone-600">{t('payout.intro')}</p>
      {account && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-stone-500">{t('payout.legalName')}</dt>
          <dd>{account.legal_name}</dd>
          <dt className="text-stone-500">{t('payout.taxId')}</dt>
          <dd className="font-mono">{account.tax_id_masked}</dd>
          <dt className="text-stone-500">{t('payout.bank')}</dt>
          <dd>{account.bank_name}</dd>
          <dt className="text-stone-500">{t('payout.iban')}</dt>
          <dd className="font-mono">{account.iban_masked}</dd>
          {account.verified_at && (
            <dd className="col-span-2 text-emerald-700">✓ {t('payout.verified', { date: dateTime(account.verified_at, 'Asia/Almaty') })}</dd>
          )}
        </dl>
      )}
      {account && !editing ? (
        <Button variant="secondary" onClick={() => setEditing(true)}>
          {t('payout.replace')}
        </Button>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <Field label={t('payout.legalName')} required maxLength={200} value={form.legal_name} onChange={set('legal_name')} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('payout.taxId')} required inputMode="numeric" placeholder="900101300123" value={form.tax_id} onChange={set('tax_id')} />
            <Field label={t('payout.bank')} required maxLength={200} value={form.bank_name} onChange={set('bank_name')} />
          </div>
          <Field label={t('payout.iban')} required placeholder="KZ00 0000 0000 0000 0000" value={form.iban} onChange={set('iban')} />
          {saveError !== null && <ErrorBox error={saveError} />}
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {t('payout.save')}
            </Button>
            {account && (
              <Button variant="secondary" onClick={() => setEditing(false)}>
                {t('common.cancel')}
              </Button>
            )}
          </div>
        </form>
      )}
    </Card>
  )
}
