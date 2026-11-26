import { useState } from 'react'
import { Link, Outlet } from 'react-router'

import { api, downloadBlob, type AdminEvent, type AdminUser, type AssignableRole, type ReportStatus } from '../../api/client'
import { Badge, Checkbox, ConfirmAction, ConfirmDialog, Empty, OrderStatusBadge, Pager, Select, Stat, Tabs } from '../../components/kit'
import { Button, ErrorBox, PageTitle, Spinner } from '../../components/ui'
import { useAuth } from '../../auth/context'
import { useDebounced } from '../../hooks/useDebounced'
import { useLoad } from '../../hooks/useLoad'
import { useI18n } from '../../i18n/context'
import { PHASE_TONE } from '../organizer/eventLabels'

const LIMIT = 25

// Platform administration (SRS 4.12).
export function AdminLayout() {
  const { t } = useI18n()
  return (
    <section className="space-y-5">
      <PageTitle title={t('admin.title')} />
      <h1 className="text-3xl font-semibold tracking-tight">{t('admin.title')}</h1>
      <Tabs
        items={[
          { to: '/admin', label: t('admin.overview'), end: true },
          { to: '/admin/users', label: t('admin.users') },
          { to: '/admin/events', label: t('nav.events') },
          { to: '/admin/reports', label: t('admin.reports') },
          { to: '/admin/orders', label: t('org.tab.orders') },
          { to: '/admin/payments', label: t('admin.payments') },
          { to: '/admin/paid-sales', label: t('admin.paidSales') },
          { to: '/admin/refunds', label: t('admin.refunds') },
          { to: '/admin/campaigns', label: t('org.tab.campaigns') },
          { to: '/admin/settings', label: t('admin.settings') },
          { to: '/support', label: t('support.title') },
        ]}
      />
      <Outlet />
    </section>
  )
}

export function SearchBox({ onChange }: { onChange: (v: string) => void }) {
  const { t } = useI18n()
  return (
    <input
      type="search"
      placeholder={t('org.search')}
      aria-label={t('org.search')}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-xl border border-stone-300 px-3 py-2.5 focus:border-stone-900 focus-visible:ring-4 focus-visible:ring-stone-900/10 focus-visible:outline-none sm:max-w-sm"
    />
  )
}

export function AdminOverviewPage() {
  const { t } = useI18n()
  const { data, error, reload } = useLoad(() => api.adminOverview(), 'overview')
  const [exportError, setExportError] = useState<unknown>(null)

  const exportCsv = async (kind: 'events' | 'orders' | 'payments') => {
    setExportError(null)
    try {
      await downloadBlob(await api.adminExportBlob(kind), `biletflow-${kind}.csv`)
    } catch (e) {
      setExportError(e)
    }
  }

  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <Spinner />
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label={t('admin.users')} value={data.users} sub={`${t('admin.suspended')}: ${data.suspended_users}`} />
        <Stat label={t('admin.organizers')} value={data.organizers} />
        <Stat label={t('admin.eventsPublished')} value={data.events_published} sub={`${t('admin.suspended')}: ${data.events_suspended}`} />
        <Stat label={t('admin.ordersConfirmed')} value={data.orders_confirmed} />
        <Stat label={t('admin.ticketsIssued')} value={data.tickets_issued} />
        <Link to="/admin/reports">
          <Stat label={t('admin.openReports')} value={data.open_reports} />
        </Link>
        <Link to="/support">
          <Stat label={t('admin.escalatedCases')} value={data.escalated_cases} />
        </Link>
        <Link to="/admin/paid-sales">
          <Stat label={t('admin.paidSalesActive')} value={data.paid_sales_active} />
        </Link>
        <Link to="/admin/payments">
          <Stat label={t('admin.paymentsFailed')} value={data.payments_failed} />
        </Link>
        <Link to="/admin/refunds">
          <Stat label={t('admin.refunds')} value={data.refunds} />
        </Link>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => exportCsv('events')}>
          ⬇ {t('admin.exportEvents')}
        </Button>
        <Button variant="secondary" onClick={() => exportCsv('orders')}>
          ⬇ {t('admin.exportOrders')}
        </Button>
        <Button variant="secondary" onClick={() => exportCsv('payments')}>
          ⬇ {t('admin.exportPayments')}
        </Button>
      </div>
      {exportError !== null && <ErrorBox error={exportError} />}
    </div>
  )
}

const ROLES: AssignableRole[] = ['attendee', 'organizer', 'platform_admin']

export function AdminUsersPage() {
  const { t } = useI18n()
  const { user: me } = useAuth()
  const [q, setQ] = useDebounced('')
  const [suspended, setSuspended] = useState(false)
  const [offset, setOffset] = useState(0)
  const { data, error, reload, setData } = useLoad(
    () => api.adminUsers({ q: q || undefined, suspended: suspended || undefined, limit: LIMIT, offset }),
    JSON.stringify([q, suspended, offset]),
  )
  const [actionError, setActionError] = useState<unknown>(null)
  const replace = (u: AdminUser) => {
    setData((d) => ({ ...d, items: d.items.map((x) => (x.id === u.id ? u : x)) }))
  }

  // One role change per user at a time (several users may be in flight); the
  // next role set is built from the row the last response returned.
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set())
  const setUserPending = (id: string, on: boolean) =>
    setPending((p) => {
      const next = new Set(p)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  const [confirmRole, setConfirmRole] = useState<{ user: AdminUser; role: AssignableRole; on: boolean } | null>(null)

  const applyRole = async (userId: string, role: AssignableRole, on: boolean) => {
    const latest = data?.items.find((x) => x.id === userId)
    if (!latest) return
    setActionError(null)
    setUserPending(userId, true)
    const current = latest.roles.filter((r): r is AssignableRole => (ROLES as string[]).includes(r))
    try {
      replace(await api.setRoles(userId, on ? [...current.filter((r) => r !== role), role] : current.filter((r) => r !== role)))
    } catch (e) {
      setActionError(e)
    } finally {
      setUserPending(userId, false)
    }
  }

  const toggleRole = (u: AdminUser, role: AssignableRole, on: boolean) => {
    if (role === 'platform_admin') setConfirmRole({ user: u, role, on })
    else void applyRole(u.id, role, on)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <SearchBox onChange={(v) => (setQ(v), setOffset(0))} />
        <Checkbox label={t('admin.onlySuspended')} checked={suspended} onChange={(v) => (setSuspended(v), setOffset(0))} />
      </div>
      {actionError !== null && <ErrorBox error={actionError} />}
      <ConfirmDialog
        open={confirmRole !== null}
        onClose={() => setConfirmRole(null)}
        title={t('admin.roleConfirmTitle')}
        description={
          confirmRole
            ? t(confirmRole.on ? 'admin.roleConfirmGrant' : 'admin.roleConfirmRevoke', {
                name: confirmRole.user.full_name,
                role: t(`role.${confirmRole.role}`),
              })
            : undefined
        }
        variant="primary"
        onConfirm={async () => {
          if (confirmRole) await applyRole(confirmRole.user.id, confirmRole.role, confirmRole.on)
        }}
      />
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('admin.noResults')}</Empty>
      ) : (
        <>
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
            {data.items.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {u.full_name} {u.is_suspended && <Badge tone="danger">{t('admin.suspended')}</Badge>}
                    {!u.email_verified && <Badge>{t('admin.unverified')}</Badge>}
                  </p>
                  <p className="text-sm text-stone-500">{u.email}</p>
                  {u.suspended_reason && <p className="text-xs text-rose-700">{u.suspended_reason}</p>}
                </div>
                <div className="flex flex-wrap gap-3">
                  {ROLES.map((r) => (
                    <Checkbox
                      key={r}
                      label={t(`role.${r}`)}
                      checked={u.roles.includes(r)}
                      disabled={pending.has(u.id) || (r === 'platform_admin' && u.id === me?.id)}
                      title={r === 'platform_admin' && u.id === me?.id ? t('admin.cannotDemoteSelf') : undefined}
                      onChange={(v) => toggleRole(u, r, v)}
                    />
                  ))}
                </div>
                {u.is_suspended ? (
                  <ConfirmAction
                    variant="secondary"
                    label={t('admin.unsuspend')}
                    title={t('admin.unsuspendUser', { name: u.full_name })}
                    onConfirm={async () => replace(await api.unsuspendUser(u.id))}
                  />
                ) : (
                  <ConfirmAction
                    label={t('admin.suspend')}
                    title={t('admin.suspendUser', { name: u.full_name })}
                    reasonLabel={t('org.reason')}
                    reasonRequired
                    onConfirm={async (reason) => replace(await api.suspendUser(u.id, reason))}
                  />
                )}
              </li>
            ))}
          </ul>
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </div>
  )
}

export function AdminEventsPage() {
  const { t, dateTime } = useI18n()
  const [q, setQ] = useDebounced('')
  const [reported, setReported] = useState(false)
  const [suspended, setSuspended] = useState(false)
  const [offset, setOffset] = useState(0)
  const { data, error, reload, setData } = useLoad(
    () => api.adminEvents({ q: q || undefined, reported: reported || undefined, suspended: suspended || undefined, limit: LIMIT, offset }),
    JSON.stringify([q, reported, suspended, offset]),
  )
  const replace = (e: AdminEvent) => {
    setData((d) => ({ ...d, items: d.items.map((x) => (x.id === e.id ? e : x)) }))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <SearchBox onChange={(v) => (setQ(v), setOffset(0))} />
        <Checkbox label={t('admin.onlyReported')} checked={reported} onChange={(v) => (setReported(v), setOffset(0))} />
        <Checkbox label={t('admin.onlySuspended')} checked={suspended} onChange={(v) => (setSuspended(v), setOffset(0))} />
      </div>
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('admin.noResults')}</Empty>
      ) : (
        <>
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
            {data.items.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    <Link to={`/events/${e.id}`} className="hover:underline">
                      {e.title}
                    </Link>{' '}
                    <Badge tone={PHASE_TONE[e.phase]}>{t(`phase.${e.phase}`)}</Badge>{' '}
                    {e.is_suspended && <Badge tone="danger">{t('admin.suspended')}</Badge>}{' '}
                    {e.open_reports > 0 && <Badge tone="warning">{t('admin.reportsCount', { n: e.open_reports })}</Badge>}
                  </p>
                  <p className="text-sm text-stone-500">
                    {dateTime(e.starts_at, e.timezone)} · {e.venue_city} · {e.organizer_email} · {t('org.registered')}: {e.registered}
                  </p>
                  {e.suspended_reason && <p className="text-xs text-rose-700">{e.suspended_reason}</p>}
                </div>
                {e.is_suspended ? (
                  <ConfirmAction
                    variant="secondary"
                    label={t('admin.unsuspend')}
                    title={t('admin.unsuspendEvent', { name: e.title })}
                    onConfirm={async () => replace(await api.unsuspendEvent(e.id))}
                  />
                ) : (
                  <ConfirmAction
                    label={t('admin.suspend')}
                    title={t('admin.suspendEvent', { name: e.title })}
                    description={t('admin.suspendEventBody')}
                    reasonLabel={t('org.reason')}
                    reasonRequired
                    onConfirm={async (reason) => replace(await api.suspendEvent(e.id, reason))}
                  />
                )}
              </li>
            ))}
          </ul>
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </div>
  )
}

const REPORT_TONE: Record<ReportStatus, 'warning' | 'success' | 'neutral'> = { open: 'warning', reviewed: 'success', dismissed: 'neutral' }

export function AdminReportsPage() {
  const { t, dateTime } = useI18n()
  const [status, setStatus] = useState<ReportStatus | ''>('open')
  const [offset, setOffset] = useState(0)
  const { data, error, reload, setData } = useLoad(
    () => api.adminReports({ report_status: status || undefined, limit: LIMIT, offset }),
    JSON.stringify([status, offset]),
  )
  const setReport = async (id: string, s: ReportStatus) => {
    const updated = await api.updateReport(id, s)
    setData((d) => ({ ...d, items: d.items.map((x) => (x.id === id ? updated : x)) }))
  }

  return (
    <div className="space-y-4">
      <div className="w-56">
        <Select label={t('org.status')} value={status} onChange={(e) => (setStatus(e.target.value as ReportStatus | ''), setOffset(0))}>
          <option value="">{t('org.all')}</option>
          {(['open', 'reviewed', 'dismissed'] as const).map((s) => (
            <option key={s} value={s}>
              {t(`reportStatus.${s}`)}
            </option>
          ))}
        </Select>
      </div>
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('admin.noResults')}</Empty>
      ) : (
        <>
          <ul className="space-y-3">
            {data.items.map((r) => (
              <li key={r.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      <Link to={`/events/${r.event_id}`} className="hover:underline">
                        {r.event_title}
                      </Link>{' '}
                      <Badge tone={REPORT_TONE[r.status]}>{t(`reportStatus.${r.status}`)}</Badge>
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm text-stone-700">{r.reason}</p>
                    <p className="text-xs text-stone-500">
                      {r.reporter_email} · {dateTime(r.created_at, 'Asia/Almaty')}
                    </p>
                  </div>
                  {r.status === 'open' && (
                    <div className="flex gap-2">
                      <ConfirmAction
                        variant="secondary"
                        label={t('admin.markReviewed')}
                        title={t('admin.markReviewedTitle', { name: r.event_title })}
                        onConfirm={() => setReport(r.id, 'reviewed')}
                      />
                      <ConfirmAction
                        variant="secondary"
                        label={t('admin.dismiss')}
                        title={t('admin.dismissTitle', { name: r.event_title })}
                        onConfirm={() => setReport(r.id, 'dismissed')}
                      />
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </div>
  )
}

export function AdminOrdersPage() {
  const { t, dateTime } = useI18n()
  const [q, setQ] = useDebounced('')
  const [offset, setOffset] = useState(0)
  const { data, error, reload } = useLoad(
    () => api.adminOrders({ q: q || undefined, limit: LIMIT, offset }),
    JSON.stringify([q, offset]),
  )
  return (
    <div className="space-y-4">
      <SearchBox onChange={(v) => (setQ(v), setOffset(0))} />
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('admin.noResults')}</Empty>
      ) : (
        <>
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
            {data.items.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {o.event.title} · {o.buyer_name}
                  </p>
                  <p className="text-sm text-stone-500">
                    {o.buyer_email} · {o.items.map((i) => `${i.ticket_type_name} × ${i.quantity}`).join(', ')} · {dateTime(o.created_at, 'Asia/Almaty')}
                  </p>
                </div>
                <OrderStatusBadge status={o.status} />
              </li>
            ))}
          </ul>
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </div>
  )
}

export function AdminCampaignsPage() {
  const { t, money } = useI18n()
  const [q, setQ] = useDebounced('')
  const [offset, setOffset] = useState(0)
  const { data, error, reload } = useLoad(
    () => api.adminCampaigns({ q: q || undefined, limit: LIMIT, offset }),
    JSON.stringify([q, offset]),
  )
  return (
    <div className="space-y-4">
      <SearchBox onChange={(v) => (setQ(v), setOffset(0))} />
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <Empty>{t('admin.noResults')}</Empty>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-stone-50 text-left text-stone-500">
                <tr>
                  <th className="px-4 py-2 font-medium">{t('event.promo')}</th>
                  <th className="px-4 py-2 font-medium">{t('support.event')}</th>
                  <th className="px-4 py-2 text-right font-medium">{t('org.promo.redemptions')}</th>
                  <th className="px-4 py-2 text-right font-medium">{t('org.tt.sold')}</th>
                  <th className="px-4 py-2 text-right font-medium">{t('org.revenue.net')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.items.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2">
                      <code className="font-semibold">{c.code}</code> <span className="text-stone-500">{c.name}</span>{' '}
                      {!c.is_active && <Badge>{t('org.promo.inactive')}</Badge>}
                    </td>
                    <td className="px-4 py-2">{c.event_title}</td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {c.stats.redemptions}
                      {c.max_redemptions !== null && ` / ${c.max_redemptions}`}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{c.stats.tickets_sold}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(c.stats.net_revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager total={data.total} offset={offset} limit={LIMIT} onChange={setOffset} />
        </>
      )}
    </div>
  )
}
