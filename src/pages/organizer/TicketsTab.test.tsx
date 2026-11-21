import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { OrganizerEvent, TicketType } from '../../api/client'
import { renderWithProviders } from '../../test/render'
import { TicketsTab } from './TicketsTab'

vi.mock('../../api/client', () => ({ api: {} }))

const tt = (over: Partial<TicketType>) =>
  ({
    id: 't1',
    name: 'Standard',
    description: null,
    price: 1000,
    currency: 'KZT',
    quantity: 100,
    max_per_order: 10,
    sales_start_at: null,
    sales_end_at: null,
    is_hidden: false,
    available: 98,
    reserved: 0,
    sold: 2,
    checked_in: 0,
    cancelled: 0,
    refunded: 0,
    ...over,
  }) as unknown as TicketType

let types: TicketType[] = []
vi.mock('./eventContext', () => ({
  useManagedEvent: () => ({
    event: {
      id: 'e1',
      timezone: 'Asia/Almaty',
      status: 'published',
      phase: 'upcoming',
      paid_sales_status: 'active',
      ticket_types: types,
    } as unknown as OrganizerEvent,
    reload: vi.fn(),
  }),
}))

describe('TicketsTab', () => {
  it('locks price and replaces Delete with Hide for a type that has sales', async () => {
    types = [tt({ sold: 2 })]
    renderWithProviders(<TicketsTab />)
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hide' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect((await screen.findAllByLabelText(/^Price/))[0]).toBeDisabled() // edit form renders before the add form
  })

  it('keeps Delete for a type without sales', () => {
    types = [tt({ sold: 0, available: 100 })]
    renderWithProviders(<TicketsTab />)
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hide' })).not.toBeInTheDocument()
  })
})
