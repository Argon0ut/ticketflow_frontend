import type { CaseCategory, CaseStatus } from '../../api/client'
import type { Tone } from '../../components/kit'

export const CASE_STATUSES: CaseStatus[] = ['open', 'in_progress', 'waiting_for_customer', 'resolved']

export const STATUS_TONE: Record<CaseStatus, Tone> = {
  open: 'info',
  in_progress: 'warning',
  waiting_for_customer: 'neutral',
  resolved: 'success',
}

// Attendees ask organizers about an event, order or ticket; organizers ask the
// platform about their account, activation, payments or technical issues (SRS 4.13).
export const ATTENDEE_CATEGORIES: CaseCategory[] = [
  'ticket_delivery',
  'payment',
  'refund',
  'seating',
  'event_information',
  'check_in',
  'account',
  'technical',
  'other',
]
export const ORGANIZER_CATEGORIES: CaseCategory[] = ['account', 'activation', 'payment', 'technical', 'other']
