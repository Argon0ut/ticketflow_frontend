import type { EventCategory, EventPhase } from '../../api/client'
import type { Tone } from '../../components/kit'

export const PHASE_TONE: Record<EventPhase, Tone> = {
  draft: 'neutral',
  upcoming: 'info',
  active: 'success',
  completed: 'neutral',
  cancelled: 'danger',
}

export const PHASES: EventPhase[] = ['draft', 'upcoming', 'active', 'completed', 'cancelled']

export const CATEGORIES: EventCategory[] = [
  'concert',
  'conference',
  'education',
  'sports',
  'theatre',
  'festival',
  'meetup',
  'exhibition',
  'other',
]

// Audit actions the backend records for an event (app/core/audit.py callers).
export const HISTORY_ACTIONS = [
  'event_created',
  'event_updated',
  'event_published',
  'event_unpublished',
  'event_cancelled',
  'event_duplicated',
  'event_suspended',
  'event_unsuspended',
  'ticket_type_created',
  'ticket_type_updated',
  'ticket_type_deleted',
  'order_cancelled',
  'payment_succeeded',
  'payment_failed',
  'order_refunded',
  'paid_sales_activated',
  'paid_sales_suspended',
  'paid_sales_resumed',
  'promo_created',
  'promo_enabled',
  'promo_disabled',
  'staff_assigned',
  'staff_updated',
  'staff_removed',
  'check_in',
  'check_in_undone',
  'support_case_opened',
  'support_case_status_changed',
] as const
