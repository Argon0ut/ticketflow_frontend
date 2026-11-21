import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link } from 'react-router'

import type { SupportCaseDetail } from '../../api/client'
import { api } from '../../api/client'
import { renderWithProviders } from '../../test/render'
import { CasePage } from './SupportPages'

vi.mock('../../api/client', () => ({ api: { supportCase: vi.fn() } }))
vi.mock('../../auth/context', () => ({
  useAuth: () => ({ user: { id: 'u1', roles: [] } }),
}))

const person = { id: 'u2', full_name: 'Person' }
const makeCase = (id: string, body: string) =>
  ({
    id,
    kind: 'attendee',
    category: 'other',
    subject: `Subject ${id}`,
    status: 'open',
    requester: person,
    assigned_to: null,
    event_id: null,
    event_title: null,
    order_id: null,
    ticket_id: null,
    escalated: false,
    can_manage: false,
    last_message_at: '2026-01-01T00:00:00Z',
    resolved_at: null,
    created_at: '2026-01-01T00:00:00Z',
    messages: [
      { id: `m-${id}`, author: person, from_staff: false, body, created_at: '2026-01-01T00:00:00Z' },
    ],
  }) as unknown as SupportCaseDetail

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn() // not implemented in jsdom
})

it('never shows case A thread while case B is loading', async () => {
  vi.mocked(api.supportCase).mockImplementation((id) =>
    id === 'A' ? Promise.resolve(makeCase('A', 'thread of A')) : new Promise(() => {}),
  )
  renderWithProviders(
    <>
      <Link to="/support/B">go to B</Link>
      <CasePage />
    </>,
    { route: '/support/A', path: '/support/:caseId' },
  )
  expect(await screen.findByText('thread of A')).toBeInTheDocument()
  await userEvent.click(screen.getByText('go to B'))
  expect(screen.queryByText('thread of A')).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toBeInTheDocument()
})
