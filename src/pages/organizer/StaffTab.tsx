import { useState, type FormEvent } from 'react'

import { api, type StaffAssignment } from '../../api/client'
import { Checkbox, Empty } from '../../components/kit'
import { Button, Card, ErrorBox, Field, Spinner } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import { useManagedEvent } from './eventContext'

// Event Admins who check attendees in with the mobile app (SRS 4.8).
export function StaffTab() {
  const { t } = useI18n()
  const { event } = useManagedEvent()
  const { data, error, reload, setData } = useLoad(() => api.staff(event.id), event.id)
  const [email, setEmail] = useState('')
  const [canUndo, setCanUndo] = useState(false)
  const [actionError, setActionError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setActionError(null)
    try {
      await fn()
    } catch (e) {
      setActionError(e)
    } finally {
      setBusy(false)
    }
  }

  const add = (e: FormEvent) => {
    e.preventDefault()
    run(async () => {
      const added = await api.addStaff(event.id, email.trim(), canUndo)
      setData([...(data ?? []), added])
      setEmail('')
      setCanUndo(false)
    })
  }

  const replace = (a: StaffAssignment) => {
    if (data) setData(data.map((x) => (x.id === a.id ? a : x)))
  }

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <Spinner />

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">{t('org.staff.intro')}</p>
      {actionError !== null && <ErrorBox error={actionError} />}
      {data.length === 0 ? (
        <Empty>{t('org.staff.none')}</Empty>
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {data.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{a.full_name}</p>
                <p className="text-sm text-slate-500">{a.email}</p>
              </div>
              <Checkbox
                label={t('org.staff.canUndo')}
                checked={a.can_undo_check_in}
                onChange={(v) => run(async () => replace(await api.updateStaff(event.id, a.id, v)))}
              />
              <Button
                variant="danger"
                className="min-h-9 px-3"
                disabled={busy}
                onClick={() =>
                  window.confirm(t('org.staff.removeConfirm', { name: a.full_name })) &&
                  run(async () => {
                    await api.removeStaff(event.id, a.id)
                    setData(data.filter((x) => x.id !== a.id))
                  })
                }
              >
                {t('common.delete')}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Card className="space-y-3">
        <h2 className="font-bold">{t('org.staff.add')}</h2>
        <form onSubmit={add} className="space-y-3">
          <Field label={t('auth.email')} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} hint={t('org.staff.emailHint')} />
          <Checkbox label={t('org.staff.canUndo')} checked={canUndo} onChange={setCanUndo} />
          <div>
            <Button type="submit" disabled={busy}>
              {t('org.staff.add')}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
