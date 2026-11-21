// HTTP client for the BiletFlow backend (ticketflow_backend). Types come from
// its OpenAPI schema: run `npm run gen:api` after backend changes.
import { saveInApp } from '../lib/nativeApp'
import type { components } from './schema'

type S = components['schemas']
export type User = S['UserOut']
export type Session = S['SessionOut']
export type EventSummary = S['EventSummaryOut']
export type PublicEvent = S['PublicEventOut']
export type PublicTicketType = S['PublicTicketTypeOut']
export type EventCategory = S['EventCategory']
export type Promo = S['PromoOut']
export type OrderIn = S['OrderIn']
export type OrderPreview = S['OrderPreviewOut']
export type Order = S['OrderOut']
export type OrderStatus = S['OrderStatus']
export type AttendeeTicket = S['AttendeeTicketOut']
export type Page<T> = { items: T[]; total: number; limit: number; offset: number }
export type EventPhase = S['EventPhase']
export type Visibility = S['Visibility']
export type OrganizerProfile = S['OrganizerProfileOut']
export type OrganizerProfileIn = S['OrganizerProfileIn']
export type OrganizerEvent = S['OrganizerEventOut']
export type EventIn = S['EventIn']
export type EventUpdate = S['EventUpdate']
export type TicketType = S['TicketTypeOut']
export type TicketTypeIn = S['TicketTypeIn']
export type TicketTypeUpdate = S['TicketTypeUpdate']
export type Ticket = S['TicketOut']
export type StaffAssignment = S['StaffAssignmentOut']
export type Campaign = S['CampaignOut']
export type CampaignIn = S['CampaignIn']
export type CampaignUpdate = S['CampaignUpdate']
export type Analytics = S['EventAnalyticsOut']
export type Dashboard = S['DashboardOut']
export type HistoryEntry = S['HistoryEntryOut']
export type CaseStatus = S['CaseStatus']
export type CaseKind = S['CaseKind']
export type CaseCategory = S['CaseCategory']
export type SupportCase = S['CaseOut']
export type SupportCaseDetail = S['CaseDetailOut']
export type CaseIn = S['CaseIn']
export type CaseUpdate = S['CaseUpdate']
export type Notification = S['NotificationOut']
export type NotificationPage = S['NotificationPage']
export type AdminOverview = S['OverviewOut']
export type AdminUser = S['AdminUserOut']
export type AdminEvent = S['AdminEventOut']
export type AdminReport = S['AdminReportOut']
export type AdminCampaign = S['AdminCampaignOut']
export type ReportStatus = S['ReportStatus']
export type AssignableRole = S['RolesIn']['roles'][number]
export type Locale = S['Locale']
// Simulated payments (SRS 4.5, 4.6, 4.9): no real money moves.
export type SimulatedOutcome = S['SimulatedOutcome']
export type PaidSales = S['PaidSalesOut']
export type PaidSalesStatus = S['PaidSalesStatus']
export type PayoutAccount = S['PayoutAccountOut']
export type PayoutAccountIn = S['PayoutAccountIn']
export type PlatformSettings = S['PlatformSettingsOut']
export type PlatformSettingsIn = S['PlatformSettingsIn']
export type PaymentKind = S['PaymentKind']
export type PaymentStatus = S['PaymentStatus']
export type AdminPaidSales = S['AdminPaidSalesOut']
export type AdminPayment = S['AdminPaymentOut']
export type AdminRefund = S['AdminRefundOut']

// Production builds can talk to another origin; development uses the Vite proxy.
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  readonly code: string
  readonly status: number
  constructor(code: string, message: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
}

const TOKENS_KEY = 'biletflow.tokens'
type Tokens = { access_token: string; refresh_token: string }

function readTokens(): Tokens | null {
  try {
    return JSON.parse(localStorage.getItem(TOKENS_KEY) ?? 'null') as Tokens | null
  } catch {
    return null
  }
}

let tokens = readTokens()
const listeners = new Set<() => void>()

export function setTokens(next: Tokens | null) {
  tokens = next
  try {
    if (next) localStorage.setItem(TOKENS_KEY, JSON.stringify(next))
    else localStorage.removeItem(TOKENS_KEY)
  } catch {
    // Not persisted; the session lasts for this tab only.
  }
  listeners.forEach((l) => l())
}

export const hasSession = () => tokens !== null

/** Notified when the session ends on its own (refresh failed). */
export function onSessionChange(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

async function send(method: string, path: string, body: unknown, auth: boolean): Promise<Response> {
  const headers: Record<string, string> = {}
  const isForm = body instanceof FormData // the browser sets the multipart boundary
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  if (auth && tokens) headers.Authorization = `Bearer ${tokens.access_token}`
  try {
    return await fetch(`${BASE}/api/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch (e) {
    throw new ApiError('network', String(e), 0)
  }
}

let refreshing: Promise<boolean> | null = null

// Access tokens live 30 minutes; renew once with the refresh token.
function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    const refreshToken = tokens?.refresh_token
    if (!refreshToken) return false
    // A network blip must not end the session; only a rejected refresh does.
    const res = await send('POST', '/auth/refresh', { refresh_token: refreshToken }, false)
    // Only a rejected token ends the session; a 5xx (e.g. backend restarting) does not.
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      setTokens(null)
      return false
    }
    if (!res.ok) throw new ApiError('server', `HTTP ${res.status}`, res.status)
    const session = (await res.json()) as Session
    setTokens({ access_token: session.access_token, refresh_token: session.refresh_token })
    return true
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

async function raw(method: string, path: string, body?: unknown): Promise<Response> {
  let res = await send(method, path, body, true)
  if (res.status === 401 && tokens && (await refresh())) res = await send(method, path, body, true)
  if (!res.ok) {
    const json = await res.json().catch(() => null)
    if (!json?.error && res.status === 422 && Array.isArray(json?.detail)) {
      const msg = (json.detail as { msg?: string }[]).map((d) => d.msg).filter(Boolean).join('; ')
      throw new ApiError('validation_error', msg, 422)
    }
    throw new ApiError(json?.error?.code ?? 'server', json?.error?.message ?? `HTTP ${res.status}`, res.status)
  }
  return res
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await raw(method, path, body)
  return (res.status === 204 ? undefined : await res.json()) as T
}

const enc = encodeURIComponent

function query(params: Record<string, string | number | boolean | undefined | null>) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}

export const api = {
  // Auth
  register: (body: S['RegisterIn']) => request<User>('POST', '/auth/register', body),
  verifyEmail: (token: string) => request<User>('POST', '/auth/verify-email', { token }),
  resendVerification: () => request<void>('POST', '/auth/resend-verification'),
  login: (email: string, password: string) => request<Session>('POST', '/auth/login', { email, password }),
  logout: () => request<void>('POST', '/auth/logout'),
  me: () => request<User>('GET', '/auth/me'),
  requestPasswordReset: (email: string) => request<void>('POST', '/auth/password-reset/request', { email }),
  confirmPasswordReset: (token: string, newPassword: string) =>
    request<void>('POST', '/auth/password-reset/confirm', { token, new_password: newPassword }),

  // Public events
  events: (p: { q?: string; category?: string; city?: string; limit?: number; offset?: number }) =>
    request<Page<EventSummary>>('GET', `/events${query(p)}`),
  event: (id: string, key?: string | null) => request<PublicEvent>('GET', `/events/${enc(id)}${query({ key })}`),
  promo: (eventId: string, p: { code?: string; c?: string; key?: string | null }) =>
    request<Promo>('GET', `/events/${enc(eventId)}/promo${query(p)}`),

  // Registration
  previewOrder: (eventId: string, body: OrderIn) =>
    request<OrderPreview>('POST', `/events/${enc(eventId)}/orders/preview`, body),
  createOrder: (eventId: string, body: OrderIn) => request<Order>('POST', `/events/${enc(eventId)}/orders`, body),

  // My orders and tickets
  myOrders: (p: { limit?: number; offset?: number } = {}) => request<Page<Order>>('GET', `/me/orders${query(p)}`),
  myOrder: (id: string) => request<Order>('GET', `/me/orders/${enc(id)}`),
  cancelOrder: (id: string, reason?: string) =>
    request<Order>('POST', `/me/orders/${enc(id)}/cancel`, { reason: reason || null }),
  payOrder: (id: string, outcome: SimulatedOutcome) => request<Order>('POST', `/me/orders/${enc(id)}/pay`, { outcome }),
  myTickets: (p: { upcoming?: boolean; limit?: number; offset?: number } = {}) =>
    request<Page<AttendeeTicket>>('GET', `/me/tickets${query(p)}`),

  reportEvent: (eventId: string, reason: string, key?: string | null) =>
    request<unknown>('POST', `/events/${enc(eventId)}/reports${query({ key })}`, { reason }),

  // Organizer
  organizerProfile: () => request<OrganizerProfile>('GET', '/me/organizer-profile'),
  saveOrganizerProfile: (body: OrganizerProfileIn) => request<OrganizerProfile>('PUT', '/me/organizer-profile', body),
  payoutAccount: () => request<PayoutAccount>('GET', '/me/payout-account'),
  savePayoutAccount: (body: PayoutAccountIn) => request<PayoutAccount>('PUT', '/me/payout-account', body),
  organizerDashboard: () => request<Dashboard>('GET', '/organizer/dashboard'),
  organizerEvents: (p: { phase?: EventPhase; past?: boolean; q?: string; limit?: number; offset?: number }) =>
    request<Page<EventSummary>>('GET', `/organizer/events${query(p)}`),
  organizerEvent: (id: string) => request<OrganizerEvent>('GET', `/organizer/events/${enc(id)}`),
  createEvent: (body: EventIn) => request<OrganizerEvent>('POST', '/organizer/events', body),
  updateEvent: (id: string, body: EventUpdate) => request<OrganizerEvent>('PATCH', `/organizer/events/${enc(id)}`, body),
  publishEvent: (id: string) => request<OrganizerEvent>('POST', `/organizer/events/${enc(id)}/publish`),
  unpublishEvent: (id: string) => request<OrganizerEvent>('POST', `/organizer/events/${enc(id)}/unpublish`),
  cancelEvent: (id: string, reason: string) =>
    request<OrganizerEvent>('POST', `/organizer/events/${enc(id)}/cancel`, { reason: reason || null }),
  duplicateEvent: (id: string) => request<OrganizerEvent>('POST', `/organizer/events/${enc(id)}/duplicate`),
  uploadCover: (id: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<OrganizerEvent>('POST', `/organizer/events/${enc(id)}/cover`, form)
  },
  createTicketType: (eventId: string, body: TicketTypeIn) =>
    request<TicketType>('POST', `/organizer/events/${enc(eventId)}/ticket-types`, body),
  updateTicketType: (eventId: string, typeId: string, body: TicketTypeUpdate) =>
    request<TicketType>('PATCH', `/organizer/events/${enc(eventId)}/ticket-types/${enc(typeId)}`, body),
  deleteTicketType: (eventId: string, typeId: string) =>
    request<void>('DELETE', `/organizer/events/${enc(eventId)}/ticket-types/${enc(typeId)}`),
  attendees: (eventId: string, p: { q?: string; ticket_status?: string; ticket_type_id?: string; limit?: number; offset?: number }) =>
    request<Page<Ticket>>('GET', `/organizer/events/${enc(eventId)}/attendees${query(p)}`),
  attendeesCsvBlob: async (eventId: string) =>
    (await raw('GET', `/organizer/events/${enc(eventId)}/attendees.csv`)).blob(),
  eventOrders: (eventId: string, p: { q?: string; order_status?: string; limit?: number; offset?: number }) =>
    request<Page<Order>>('GET', `/organizer/events/${enc(eventId)}/orders${query(p)}`),
  cancelEventOrder: (eventId: string, orderId: string, reason: string) =>
    request<Order>('POST', `/organizer/events/${enc(eventId)}/orders/${enc(orderId)}/cancel`, { reason: reason || null }),
  refundEventOrder: (eventId: string, orderId: string, reason: string) =>
    request<Order>('POST', `/organizer/events/${enc(eventId)}/orders/${enc(orderId)}/refund`, { reason: reason || null }),
  paidSales: (eventId: string) => request<PaidSales>('GET', `/organizer/events/${enc(eventId)}/paid-sales`),
  activatePaidSales: (eventId: string, outcome: SimulatedOutcome, acceptTerms: boolean) =>
    request<PaidSales>('POST', `/organizer/events/${enc(eventId)}/paid-sales/activate`, { accept_terms: acceptTerms, outcome }),
  staff: (eventId: string) => request<StaffAssignment[]>('GET', `/organizer/events/${enc(eventId)}/staff`),
  addStaff: (eventId: string, email: string, canUndo: boolean) =>
    request<StaffAssignment>('POST', `/organizer/events/${enc(eventId)}/staff`, { email, can_undo_check_in: canUndo }),
  updateStaff: (eventId: string, id: string, canUndo: boolean) =>
    request<StaffAssignment>('PATCH', `/organizer/events/${enc(eventId)}/staff/${enc(id)}`, { can_undo_check_in: canUndo }),
  removeStaff: (eventId: string, id: string) =>
    request<void>('DELETE', `/organizer/events/${enc(eventId)}/staff/${enc(id)}`),
  campaigns: (eventId: string) => request<Campaign[]>('GET', `/organizer/events/${enc(eventId)}/campaigns`),
  createCampaign: (eventId: string, body: CampaignIn) =>
    request<Campaign>('POST', `/organizer/events/${enc(eventId)}/campaigns`, body),
  updateCampaign: (eventId: string, id: string, body: CampaignUpdate) =>
    request<Campaign>('PATCH', `/organizer/events/${enc(eventId)}/campaigns/${enc(id)}`, body),
  campaignQrBlob: async (eventId: string, id: string, format: 'svg' | 'png') =>
    (await raw('GET', `/organizer/events/${enc(eventId)}/campaigns/${enc(id)}/qr.${format}`)).blob(),
  analytics: (eventId: string, p: { date_from?: string; date_to?: string; ticket_type_id?: string }) =>
    request<Analytics>('GET', `/organizer/events/${enc(eventId)}/analytics${query(p)}`),
  history: (eventId: string, p: { date_from?: string; date_to?: string; action?: string; limit?: number; offset?: number }) =>
    request<Page<HistoryEntry>>('GET', `/organizer/events/${enc(eventId)}/history${query(p)}`),

  // Support
  cases: (p: { scope?: 'all' | 'mine' | 'handling'; case_status?: CaseStatus; kind?: CaseKind; event_id?: string; escalated?: boolean; limit?: number; offset?: number }) =>
    request<Page<SupportCase>>('GET', `/support/cases${query(p)}`),
  supportCase: (id: string) => request<SupportCaseDetail>('GET', `/support/cases/${enc(id)}`),
  openCase: (body: CaseIn) => request<SupportCaseDetail>('POST', '/support/cases', body),
  updateCase: (id: string, body: CaseUpdate) => request<SupportCaseDetail>('PATCH', `/support/cases/${enc(id)}`, body),
  sendMessage: (id: string, body: string) => request<unknown>('POST', `/support/cases/${enc(id)}/messages`, { body }),

  // Notifications
  notifications: (p: { unread_only?: boolean; limit?: number; offset?: number } = {}) =>
    request<NotificationPage>('GET', `/notifications${query(p)}`),
  markRead: (id: string) => request<void>('POST', `/notifications/${enc(id)}/read`),
  markAllRead: () => request<void>('POST', '/notifications/read-all'),

  // Platform admin
  adminOverview: () => request<AdminOverview>('GET', '/admin/overview'),
  adminUsers: (p: { q?: string; suspended?: boolean; limit?: number; offset?: number }) =>
    request<Page<AdminUser>>('GET', `/admin/users${query(p)}`),
  suspendUser: (id: string, reason: string) => request<AdminUser>('POST', `/admin/users/${enc(id)}/suspend`, { reason }),
  unsuspendUser: (id: string) => request<AdminUser>('POST', `/admin/users/${enc(id)}/unsuspend`),
  setRoles: (id: string, roles: AssignableRole[]) => request<AdminUser>('PUT', `/admin/users/${enc(id)}/roles`, { roles }),
  adminEvents: (p: { q?: string; suspended?: boolean; reported?: boolean; limit?: number; offset?: number }) =>
    request<Page<AdminEvent>>('GET', `/admin/events${query(p)}`),
  suspendEvent: (id: string, reason: string) => request<AdminEvent>('POST', `/admin/events/${enc(id)}/suspend`, { reason }),
  unsuspendEvent: (id: string) => request<AdminEvent>('POST', `/admin/events/${enc(id)}/unsuspend`),
  adminReports: (p: { report_status?: ReportStatus; limit?: number; offset?: number }) =>
    request<Page<AdminReport>>('GET', `/admin/reports${query(p)}`),
  updateReport: (id: string, status: ReportStatus) => request<AdminReport>('PATCH', `/admin/reports/${enc(id)}`, { status }),
  adminOrders: (p: { q?: string; order_status?: string; limit?: number; offset?: number }) =>
    request<Page<Order>>('GET', `/admin/orders${query(p)}`),
  adminCampaigns: (p: { q?: string; limit?: number; offset?: number }) =>
    request<Page<AdminCampaign>>('GET', `/admin/campaigns${query(p)}`),
  adminSettings: () => request<PlatformSettings>('GET', '/admin/settings'),
  saveAdminSettings: (body: PlatformSettingsIn) => request<PlatformSettings>('PUT', '/admin/settings', body),
  adminActivations: (p: { status?: PaidSalesStatus; limit?: number; offset?: number }) =>
    request<Page<AdminPaidSales>>('GET', `/admin/activations${query(p)}`),
  suspendPaidSales: (eventId: string, reason: string) =>
    request<PaidSales>('POST', `/admin/events/${enc(eventId)}/paid-sales/suspend`, { reason }),
  resumePaidSales: (eventId: string) => request<PaidSales>('POST', `/admin/events/${enc(eventId)}/paid-sales/resume`),
  adminPayments: (p: { q?: string; status?: PaymentStatus; kind?: PaymentKind; limit?: number; offset?: number }) =>
    request<Page<AdminPayment>>('GET', `/admin/payments${query(p)}`),
  adminRefunds: (p: { limit?: number; offset?: number }) => request<Page<AdminRefund>>('GET', `/admin/refunds${query(p)}`),
  adminExportBlob: async (kind: 'events' | 'orders' | 'payments') => (await raw('GET', `/admin/exports/${kind}.csv`)).blob(),

  // Authenticated files: fetched with the bearer token, then shown or saved locally.
  ticketQrBlob: async (ticketId: string) => (await raw('GET', `/me/tickets/${enc(ticketId)}/qr.svg`)).blob(),
  orderPdfBlob: async (orderId: string) => (await raw('GET', `/me/orders/${enc(orderId)}/pdf`)).blob(),
  ticketPdfBlob: async (ticketId: string) => (await raw('GET', `/me/tickets/${enc(ticketId)}/pdf`)).blob(),
}

export async function downloadBlob(blob: Blob, filename: string) {
  if (await saveInApp(blob, filename)) return
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
