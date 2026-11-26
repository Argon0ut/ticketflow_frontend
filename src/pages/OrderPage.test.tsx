import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { api, ApiError, type Order } from '../api/client'
import { renderWithProviders } from '../test/render'
import { OrderPage } from './OrderPage'

vi.mock('../api/client', async (orig) => ({
  ...(await orig<typeof import('../api/client')>()),
  api: { myOrder: vi.fn(), payOrder: vi.fn(), cancelOrder: vi.fn(), ticketQrBlob: vi.fn(), orderPdfBlob: vi.fn() },
}))

const MINUTE = 60_000

// A paid order waiting for the simulated payment, its tickets held for 10 minutes.
const held = (over: Record<string, unknown> = {}) =>
  ({
    id: 'o1',
    status: 'pending_payment',
    total: 8000,
    discount_total: 0,
    currency: 'KZT',
    buyer_email: 'aruzhan@example.com',
    expires_at: new Date(Date.now() + 10 * MINUTE).toISOString(),
    paid_at: null,
    payment: null,
    refund: null,
    items: [{ ticket_type_id: 't1', ticket_type_name: 'Standard', quantity: 1, line_total: 8000 }],
    event: {
      id: 'e1',
      title: 'Jazz Night',
      phase: 'upcoming',
      timezone: 'Asia/Almaty',
      starts_at: '2026-12-03T14:00:00Z',
      venue_name: 'Philharmonic',
      venue_city: 'Almaty',
    },
    tickets: [],
    ...over,
  }) as unknown as Order

const paid = () =>
  held({
    status: 'confirmed',
    expires_at: null,
    paid_at: '2026-11-21T10:05:00Z',
    payment: { status: 'succeeded', amount: 8000, currency: 'KZT', reference: 'SIM-TEST1' },
    tickets: [{ id: 'tk1', status: 'valid', attendee_name: 'Aruzhan', ticket_type_name: 'Standard', checked_in_at: null }],
  })

const show = () => renderWithProviders(<OrderPage />, { route: '/orders/o1', path: '/orders/:orderId' })
const payButton = () => screen.getByRole('button', { name: /^Pay / })

describe('OrderPage simulated payment (SRS 4.6)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // jsdom has no object URLs; the ticket QR is shown from one.
    URL.createObjectURL = vi.fn(() => 'blob:qr')
    URL.revokeObjectURL = vi.fn()
    vi.mocked(api.ticketQrBlob).mockResolvedValue(new Blob(['<svg/>'], { type: 'image/svg+xml' }))
  })
  afterEach(() => vi.restoreAllMocks())

  it('pays a held order and shows the ticket with its QR code', async () => {
    vi.mocked(api.myOrder).mockResolvedValue(held())
    vi.mocked(api.payOrder).mockResolvedValue(paid())
    show()
    expect(await screen.findByRole('heading', { level: 1, name: 'Pay for your order' })).toBeInTheDocument()
    await userEvent.click(payButton())
    expect(api.payOrder).toHaveBeenCalledWith('o1', 'approve')
    expect(await screen.findByRole('heading', { level: 1, name: 'You are going!' })).toBeInTheDocument()
    expect(screen.getByText(/SIM-TEST1/)).toBeInTheDocument()
    expect(await screen.findByAltText('QR tk1')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Pay / })).not.toBeInTheDocument()
  })

  it('keeps the order payable after a simulated decline', async () => {
    vi.mocked(api.myOrder).mockResolvedValue(held())
    vi.mocked(api.payOrder).mockRejectedValue(new ApiError('payment_declined', 'declined', 402))
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Simulate a declined card' }))
    expect(api.payOrder).toHaveBeenCalledWith('o1', 'decline')
    expect(await screen.findByText('The bank declined the payment (simulated). Please try again.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Pay for your order' })).toBeInTheDocument()
    expect(payButton()).toBeEnabled()
  })

  it('explains when the server says the hold already ran out', async () => {
    vi.mocked(api.myOrder).mockResolvedValue(held())
    vi.mocked(api.payOrder).mockRejectedValue(new ApiError('checkout_expired', 'expired', 409))
    show()
    await userEvent.click(await screen.findByRole('button', { name: /^Pay / }))
    expect(await screen.findByText('The payment time ran out. Please start a new order.')).toBeInTheDocument()
  })

  it('blocks payment once the hold has run out on the clock', async () => {
    vi.mocked(api.myOrder).mockResolvedValue(held({ expires_at: new Date(Date.now() - 1000).toISOString() }))
    show()
    expect(await screen.findByText('Your tickets are held for another 0:00.')).toBeInTheDocument()
    expect(payButton()).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Simulate a declined card' })).toBeDisabled()
  })

  it('shows an expired order with a way back to the event and no payment buttons', async () => {
    vi.mocked(api.myOrder).mockResolvedValue(held({ status: 'expired' }))
    show()
    expect(
      await screen.findByText('The payment time ran out and the tickets were released. Start a new order from the event page.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to the event' })).toHaveAttribute('href', '/events/e1')
    expect(screen.queryByRole('button', { name: /^Pay / })).not.toBeInTheDocument()
  })

  it('releases the held tickets when the buyer cancels and confirms', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    // One server-side order: a cancelled order stops polling, which reloads it once more.
    let server = held()
    vi.mocked(api.myOrder).mockImplementation(async () => server)
    vi.mocked(api.cancelOrder).mockImplementation(async () => (server = held({ status: 'cancelled' })))
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel order' }))
    expect(confirm).toHaveBeenCalledWith('Cancel this order? The held tickets will be released.')
    expect(api.cancelOrder).toHaveBeenCalledWith('o1')
    expect(await screen.findByText('The order was cancelled before payment. Nothing was charged.')).toBeInTheDocument()
  })
})
