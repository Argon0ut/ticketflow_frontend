import { useOutletContext } from 'react-router'

import type { OrganizerEvent } from '../../api/client'

export interface ManagedEventContext {
  event: OrganizerEvent
  setEvent: (e: OrganizerEvent) => void
  reload: () => void
}

export const useManagedEvent = () => useOutletContext<ManagedEventContext>()
