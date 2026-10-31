import { useState, type FormEvent } from 'react'

import { api, ApiError, type OrganizerProfile, type OrganizerProfileIn } from '../../api/client'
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
      <h1 className="text-2xl font-bold">{t('org.become.title')}</h1>
      <p className="text-slate-600">{t('org.become.body')}</p>
      <ProfileForm initial={{}} onSaved={reloadUser} />
    </Card>
  )
}

export function OrganizerProfilePage() {
  const { t } = useI18n()
  // 404 means "no profile yet": show an empty form.
  const { data, error, isLoading, reload } = useLoad(
    () => api.organizerProfile().catch((e: unknown) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e))),
    'profile',
  )
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (isLoading) return <Spinner />
  return (
    <Card className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">{t('org.profile.title')}</h1>
      <ProfileForm initial={data ?? {}} onSaved={async () => reload()} />
    </Card>
  )
}
