import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'

import { api, type CaseKind, type CaseStatus, type SupportCase } from '../../api/client'
import { useAuth } from '../../auth/context'
import { Badge, Empty, Pager, Select, TextArea } from '../../components/kit'
import { Button, ButtonLink, Card, ErrorBox, Field, Notice, PageTitle, Spinner } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import { ATTENDEE_CATEGORIES, CASE_STATUSES, ORGANIZER_CATEGORIES, STATUS_TONE } from './supportLabels'

const LIMIT = 20
// Chat-like thread over REST: refresh while the case is open (no sockets in the MVP).
const POLL_MS = 10_000

export function CaseList({ cases }: { cases: SupportCase[] }) {
  const { t, dateTime } = useI18n()
  return (
    <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
      {cases.map((c) => (
        <li key={c.id}>
          <Link to={`/support/${c.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-stone-50">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{c.subject}</p>
              <p className="text-sm text-stone-500">
                {t(`caseCategory.${c.category}`)}
                {c.event_title && ` · ${c.event_title}`} · {c.requester.full_name} · {dateTime(c.last_message_at, 'Asia/Almaty')}
              </p>
            </div>
            {c.escalated && <Badge tone="danger">{t('support.escalated')}</Badge>}
            <Badge tone={STATUS_TONE[c.status]}>{t(`caseStatus.${c.status}`)}</Badge>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function SupportListPage() {
  const { t } = useI18n()
  const { user } = useAuth()
  const isStaff = !!user && (user.roles.includes('organizer') || user.roles.includes('platform_admin'))
  const [scope, setScope] = useState<'mine' | 'handling'>('mine')
  const [status, setStatus] = useState<CaseStatus | ''>('')
  const [offset, setOffset] = useState(0)
  const { data, error, reload } = useLoad(
    () => api.cases({ scope, case_status: status || undefined, limit: LIMIT, offset }),
    JSON.stringify([scope, status, offset]),
  )

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle title={t('support.title')} />
        <h1 className="text-3xl font-semibold tracking-tight">{t('support.title')}</h1>
        <ButtonLink to="/support/new">+ {t('support.new')}</ButtonLink>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {isStaff && (
          <div className="flex rounded-xl border border-stone-300 p-1" role="group">
            {(['mine', 'handling'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={scope === s}
                onClick={() => (setScope(s), setOffset(0))}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${scope === s ? 'bg-stone-950 text-white' : 'text-stone-600'}`}
              >
                {t(`support.scope.${s}`)}
              </button>
            ))}
          </div>
        )}
        <div className="w-56">
          <Select label={t('org.status')} value={status} onChange={(e) => (setStatus(e.target.value as CaseStatus | ''), setOffset(0))}>
            <option value="">{t('org.all')}</option>
            {CASE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`caseStatus.${s}`)}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('support.none')}</Empty>
      ) : (
        <>
          <CaseList cases={data.items} />
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </section>
  )
}

/**
 * New case. Opened with context from an event, order or ticket page
 * (?event_id=&order_id=&ticket_id=), or as an organizer's platform request.
 */
export function NewCasePage() {
  const { t } = useI18n()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const eventId = params.get('event_id')
  const orderId = params.get('order_id')
  const ticketId = params.get('ticket_id')
  const hasContext = !!(eventId || orderId || ticketId)
  const canAskPlatform = !!user?.roles.includes('organizer')
  const [kind, setKind] = useState<CaseKind>(hasContext || !canAskPlatform ? 'attendee' : 'organizer')
  const categories = kind === 'attendee' ? ATTENDEE_CATEGORIES : ORGANIZER_CATEGORIES
  const [category, setCategory] = useState(categories[0])
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const created = await api.openCase({
        kind,
        category,
        subject,
        message,
        event_id: eventId,
        order_id: orderId,
        ticket_id: ticketId,
        event_key: params.get('key'),
      })
      navigate(`/support/${created.id}`, { replace: true })
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  return (
    <Card className="mx-auto max-w-xl space-y-4">
      <PageTitle title={t('support.new')} />
      <h1 className="text-3xl font-semibold tracking-tight">{t('support.new')}</h1>
      {hasContext && <Notice>{t('support.contextAttached')}</Notice>}
      {!hasContext && kind === 'attendee' && <Notice>{t('support.needContext')}</Notice>}
      <form onSubmit={submit} className="space-y-3">
        {canAskPlatform && !hasContext && (
          <Select
            label={t('support.to')}
            value={kind}
            onChange={(e) => {
              const k = e.target.value as CaseKind
              setKind(k)
              setCategory((k === 'attendee' ? ATTENDEE_CATEGORIES : ORGANIZER_CATEGORIES)[0])
            }}
          >
            <option value="organizer">{t('support.toPlatform')}</option>
            <option value="attendee">{t('support.toOrganizer')}</option>
          </Select>
        )}
        <Select label={t('support.category')} value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
          {categories.map((c) => (
            <option key={c} value={c}>
              {t(`caseCategory.${c}`)}
            </option>
          ))}
        </Select>
        <Field label={t('support.subject')} required maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} />
        <TextArea label={t('support.message')} required rows={5} value={message} onChange={(e) => setMessage(e.target.value)} />
        {error !== null && <ErrorBox error={error} />}
        <Button type="submit" disabled={busy}>
          {t('support.send')}
        </Button>
      </form>
    </Card>
  )
}

export function CasePage() {
  const { caseId = '' } = useParams()
  return <CaseView key={caseId} caseId={caseId} />
}

function CaseView({ caseId }: { caseId: string }) {
  const { t, dateTime } = useI18n()
  const { user } = useAuth()
  const { data: c, error, reload, setData } = useLoad(() => api.supportCase(caseId), caseId, POLL_MS)
  const [reply, setReply] = useState('')
  const [actionError, setActionError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const count = c?.messages.length ?? 0

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest' })
  }, [count])

  if (error && !c) return <ErrorBox error={error} onRetry={reload} />
  if (!c || !user) return <Spinner />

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

  const send = (e: FormEvent) => {
    e.preventDefault()
    if (!reply.trim()) return
    run(async () => {
      await api.sendMessage(c.id, reply.trim())
      setReply('')
      setData(await api.supportCase(c.id))
    })
  }

  const update = (body: Parameters<typeof api.updateCase>[1]) => run(async () => setData(await api.updateCase(c.id, body)))
  const isRequester = c.requester.id === user.id

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <Link to="/support" className="text-sm text-stone-950 underline decoration-stone-300 underline-offset-4 hover:decoration-stone-950">
        ← {t('support.title')}
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{c.subject}</h1>
        <Badge tone={STATUS_TONE[c.status]}>{t(`caseStatus.${c.status}`)}</Badge>
        {c.escalated && <Badge tone="danger">{t('support.escalated')}</Badge>}
      </div>
      <dl className="grid gap-1 text-sm text-stone-600 sm:grid-cols-2">
        <div>
          {t('support.category')}: {t(`caseCategory.${c.category}`)}
        </div>
        <div>
          {t('support.requester')}: {c.requester.full_name}
        </div>
        {c.event_title && (
          <div>
            {t('support.event')}: {c.event_title}
          </div>
        )}
        {c.order_id && (
          <div>
            {t('order.number', { id: c.order_id.slice(0, 8) })}
            {c.ticket_id && ` · ${t('ticket.id')} ${c.ticket_id.slice(0, 8)}`}
          </div>
        )}
        <div>
          {t('support.assignee')}: {c.assigned_to?.full_name ?? '—'}
        </div>
      </dl>

      {/* Staff controls: status, assignment and escalation (SRS 4.13). */}
      {(c.can_manage || isRequester) && (
        <Card className="flex flex-wrap items-end gap-3">
          {c.can_manage && (
            <>
              <div className="w-60">
                <Select label={t('org.status')} value={c.status} disabled={busy} onChange={(e) => update({ status: e.target.value as CaseStatus })}>
                  {CASE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t(`caseStatus.${s}`)}
                    </option>
                  ))}
                </Select>
              </div>
              {c.assigned_to?.id === user.id ? (
                <Button variant="secondary" disabled={busy} onClick={() => update({ unassign: true })}>
                  {t('support.unassign')}
                </Button>
              ) : (
                <Button variant="secondary" disabled={busy} onClick={() => update({ assigned_to_id: user.id })}>
                  {t('support.assignMe')}
                </Button>
              )}
            </>
          )}
          {!c.escalated && c.status !== 'resolved' && (
            <Button variant="secondary" disabled={busy} onClick={() => update({ escalated: true })}>
              {t('support.escalate')}
            </Button>
          )}
          {c.escalated && user.roles.includes('platform_admin') && (
            <Button variant="secondary" disabled={busy} onClick={() => update({ escalated: false })}>
              {t('support.deescalate')}
            </Button>
          )}
        </Card>
      )}
      {actionError !== null && <ErrorBox error={actionError} />}

      <ol className="space-y-3">
        {c.messages.map((m) => {
          const mine = m.author.id === user.id
          return (
            <li key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${mine ? 'bg-stone-950 text-white' : m.from_staff ? 'border border-sky-200 bg-sky-50' : 'border border-stone-200 bg-white'}`}>
                <p className={`text-xs ${mine ? 'text-stone-300' : 'text-stone-500'}`}>
                  {m.author.full_name}
                  {m.from_staff && ` · ${t('support.staff')}`} · {dateTime(m.created_at, 'Asia/Almaty')}
                </p>
                <p className="mt-1 whitespace-pre-line">{m.body}</p>
              </div>
            </li>
          )
        })}
      </ol>
      <div ref={bottom} />

      <form onSubmit={send} className="space-y-2">
        <TextArea label={t('support.reply')} rows={3} value={reply} onChange={(e) => setReply(e.target.value)} />
        <Button type="submit" disabled={busy || !reply.trim()}>
          {t('support.send')}
        </Button>
      </form>
    </section>
  )
}
