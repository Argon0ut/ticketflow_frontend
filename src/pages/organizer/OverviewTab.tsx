import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { api } from '../../api/client'
import { ConfirmAction, Stat } from '../../components/kit'
import { Button, Card, ErrorBox, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/context'
import { copyText } from '../../lib/nativeApp'
import { useManagedEvent } from './eventContext'
import { EventForm } from './EventForm'

export function OverviewTab() {
  const { t } = useI18n()
  const { event, setEvent } = useManagedEvent()
  const navigate = useNavigate()
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState(false)
  const shareRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(id)
  }, [copied])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const editable = event.status !== 'cancelled' && event.phase !== 'completed'
  // The API's url already carries the access key for private events (app/modules/events/service.py event_url).
  const shareUrl = event.url
  const capacity = event.capacity ?? event.ticket_types.reduce((n, tt) => n + tt.quantity, 0)

  return (
    <div className="space-y-6">
      {event.is_suspended && <Notice tone="warning">{t('org.suspendedBody', { reason: event.suspended_reason ?? '' })}</Notice>}
      {event.status === 'cancelled' && (
        <Notice tone="warning">{t('org.cancelledBody', { reason: event.cancel_reason ?? '' })}</Notice>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={t('org.registered')} value={event.registered} />
        <Stat label={t('org.checkedIn')} value={event.checked_in} />
        <Stat label={t('org.capacity')} value={capacity || '—'} />
        <Stat label={t('org.ticketTypes')} value={event.ticket_types.length} />
      </div>

      {error !== null && <ErrorBox error={error} />}

      <Card className="space-y-4">
        <h2 className="font-semibold">{t('org.actions')}</h2>
        <div className="flex flex-wrap gap-2">
          {event.status === 'draft' && (
            <Button disabled={busy} onClick={() => run(async () => setEvent(await api.publishEvent(event.id)))}>
              {t('org.publish')}
            </Button>
          )}
          {event.status === 'published' && event.phase === 'upcoming' && (
            <ConfirmAction
              label={t('org.unpublish')}
              title={t('org.unpublishTitle')}
              description={t('org.unpublishBody', { n: event.registered })}
              variant="secondary"
              onConfirm={async () => setEvent(await api.unpublishEvent(event.id))}
            />
          )}
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => run(async () => navigate(`/organizer/events/${(await api.duplicateEvent(event.id)).id}`))}
          >
            {t('org.duplicate')}
          </Button>
          {event.status !== 'cancelled' && event.phase !== 'completed' && (
            <ConfirmAction
              label={t('org.cancelEvent')}
              title={t('org.cancelEventTitle')}
              description={t('org.cancelEventBody')}
              reasonLabel={t('org.reason')}
              onConfirm={async (reason) => setEvent(await api.cancelEvent(event.id, reason))}
            />
          )}
        </div>
        {event.status === 'draft' && <p className="text-sm text-stone-500">{t('org.publishHint')}</p>}

        {event.status === 'published' && (
          <div className="space-y-1">
            <p className="text-sm text-stone-600">{t('org.shareLink')}</p>
            <div className="flex gap-2">
              <input ref={shareRef} readOnly value={shareUrl} className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-sm" />
              <Button
                variant="secondary"
                onClick={async () => {
                  // Inside the phone app copyText goes through the bridge; in a browser the
                  // clipboard can be refused (e.g. plain HTTP), so select the link instead.
                  try {
                    await copyText(shareUrl)
                    setCopied(true)
                  } catch {
                    shareRef.current?.select()
                  }
                }}
              >
                {copied ? '✓' : t('org.copy')}
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">{t('org.cover')}</h2>
        {event.cover_image_url && (
          <img src={event.cover_image_url} alt="" className="aspect-[16/9] w-full max-w-md rounded-xl object-cover" />
        )}
        {editable && (
          <label className="block text-sm">
            <span className="text-stone-600">{t('org.coverHint')}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              className="mt-1 block text-sm"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) run(async () => setEvent(await api.uploadCover(event.id, file)))
                e.target.value = ''
              }}
            />
          </label>
        )}
      </Card>

      {editable && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{t('org.details')}</h2>
            <Button variant="secondary" onClick={() => setEditing(!editing)}>
              {editing ? t('common.cancel') : t('common.edit')}
            </Button>
          </div>
          {editing && (
            <EventForm
              initial={event}
              submitLabel={t('common.save')}
              onSubmit={async (body) => {
                setEvent(await api.updateEvent(event.id, body))
                setEditing(false)
              }}
            />
          )}
        </Card>
      )}
    </div>
  )
}
