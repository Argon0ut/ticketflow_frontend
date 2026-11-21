import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { api, ApiError, type OrderPreview, type Promo, type PublicEvent } from '../api/client'
import { renderWithProviders } from '../test/render'
import { EventPage } from './EventPage'

vi.mock('../api/client', async (orig) => ({
  ...(await orig<typeof import('../api/client')>()),
  api: { event: vi.fn(), promo: vi.fn(), previewOrder: vi.fn(), createOrder: vi.fn(), reportEvent: vi.fn() },
}))
vi.mock('../auth/context', () => ({ useAuth: () => ({ user: { id: 'u1', roles: ['attendee'] } }) }))

const tt = (id: string, name: string, price: number) => ({
  id,
  name,
  price,
  currency: 'KZT',
  available: 10,
  max_per_order: 5,
  on_sale: true,
  sold_out: false,
  description: null,
})

const mkEvent = (paidOpen: boolean) =>
  ({
    id: 'e1',
    title: 'Big Show',
    category: 'concert',
    phase: 'upcoming',
    on_sale: true,
    paid_sales_open: paidOpen,
    starts_at: '2026-05-01T10:00:00Z',
    timezone: 'Asia/Almaty',
    venue_name: 'Hall',
    venue_address: 'Street 1',
    venue_city: 'Almaty',
    description: 'desc',
    refund_policy: null,
    cover_image_url: null,
    organizer: { display_name: 'Org' },
    ticket_types: [tt('t1', 'Free', 0), tt('t2', 'VIP', 5000)],
  }) as unknown as PublicEvent

const show = () => renderWithProviders(<EventPage />, { route: '/events/e1', path: '/events/:eventId' })

describe('EventPage', () => {
  it('disables a paid ticket type while paid sales are not open', async () => {
    vi.mocked(api.event).mockResolvedValue(mkEvent(false))
    show()
    expect(await screen.findByRole('button', { name: '+ VIP' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '+ Free' })).toBeEnabled()
  })

  it('drops the applied promo and its notice when preview rejects with promo_*', async () => {
    vi.mocked(api.event).mockResolvedValue(mkEvent(true))
    vi.mocked(api.promo).mockResolvedValue({ code: 'SALE' } as unknown as Promo)
    vi.mocked(api.previewOrder)
      .mockResolvedValueOnce({ subtotal: 5000, discount_total: 500, total: 4500, currency: 'KZT' } as unknown as OrderPreview)
      .mockRejectedValue(new ApiError('promo_expired', 'expired', 422))
    show()
    await userEvent.type(await screen.findByLabelText('Promo code'), 'sale')
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('Promo code SALE applied')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '+ VIP' }))
    expect(await screen.findByText(/4\D?500/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '+ VIP' }))
    expect(await screen.findByText('The promo code has expired.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Promo code SALE applied')).not.toBeInTheDocument())
    expect(screen.queryByText(/4\D?500/)).not.toBeInTheDocument()
  })
})
