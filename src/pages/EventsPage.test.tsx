import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { api, type EventSummary } from '../api/client'
import { renderWithProviders } from '../test/render'
import { EventsPage } from './EventsPage'

vi.mock('../api/client', () => ({ api: { events: vi.fn() } }))

const ev = (id: string, title: string) =>
  ({
    id,
    title,
    category: 'concert',
    phase: 'upcoming',
    starts_at: '2026-05-01T10:00:00Z',
    timezone: 'Asia/Almaty',
    venue_name: 'Hall',
    venue_city: 'Almaty',
    cover_image_url: null,
  }) as unknown as EventSummary

const page = (items: EventSummary[], total = 10) => ({ items, total, limit: 12, offset: 0 })

describe('EventsPage', () => {
  it('double-click on load more requests the next page once', async () => {
    let resolve!: (p: ReturnType<typeof page>) => void
    vi.mocked(api.events)
      .mockResolvedValueOnce(page([ev('1', 'First')]))
      .mockReturnValueOnce(new Promise((r) => (resolve = r)))
    renderWithProviders(<EventsPage />)
    const btn = await screen.findByRole('button', { name: 'Show more' })
    await userEvent.dblClick(btn)
    expect(api.events).toHaveBeenCalledTimes(2)
    expect(btn).toBeDisabled()
    resolve(page([ev('2', 'Second')]))
    expect(await screen.findByText('Second')).toBeInTheDocument()
  })

  it('drops a pending extra page when the filter changes', async () => {
    let resolve!: (p: ReturnType<typeof page>) => void
    vi.mocked(api.events).mockReset()
    vi.mocked(api.events).mockImplementation((p) => {
      if (p.city === 'Astana') return Promise.resolve(page([ev('9', 'Astana show')], 1))
      if (p.offset) return new Promise((r) => (resolve = r))
      return Promise.resolve(page([ev('1', 'First')]))
    })
    renderWithProviders(<EventsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Show more' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'City' }), 'Astana')
    expect(await screen.findByText('Astana show')).toBeInTheDocument()
    await act(async () => resolve(page([ev('2', 'Stale page')])))
    expect(screen.queryByText('Stale page')).not.toBeInTheDocument()
    expect(screen.queryByText('First')).not.toBeInTheDocument()
  })
})
