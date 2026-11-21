import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { api, type AdminUser } from '../../api/client'
import { renderWithProviders } from '../../test/render'
import { AdminUsersPage } from './AdminPages'

vi.mock('../../api/client', () => ({
  api: { adminUsers: vi.fn(), setRoles: vi.fn() },
  downloadBlob: vi.fn(),
}))
vi.mock('../../auth/context', () => ({
  useAuth: () => ({ user: { id: 'me', roles: ['platform_admin'] } }),
}))

const mk = (id: string, name: string, roles: string[]) =>
  ({
    id,
    full_name: name,
    email: `${id}@x.kz`,
    roles,
    is_suspended: false,
    suspended_reason: null,
    email_verified: true,
  }) as unknown as AdminUser

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
})

beforeEach(() => {
  vi.mocked(api.adminUsers).mockResolvedValue({
    items: [mk('me', 'Me Admin', ['attendee', 'platform_admin']), mk('u2', 'Other User', ['attendee'])],
    total: 2,
    limit: 25,
    offset: 0,
  })
})

const rowOf = async (name: string) => (await screen.findByText(name)).closest('li') as HTMLElement
const box = (row: HTMLElement, label: string) => within(row).getByRole('checkbox', { name: label })


describe('AdminUsersPage roles', () => {
  it('disables platform_admin on the signed-in admin own row', async () => {
    renderWithProviders(<AdminUsersPage />)
    const row = await rowOf('Me Admin')
    expect(box(row, 'Admin')).toBeDisabled()
  })

  it('grants platform_admin only after Confirm', async () => {
    vi.mocked(api.setRoles).mockResolvedValue(mk('u2', 'Other User', ['attendee', 'platform_admin']))
    renderWithProviders(<AdminUsersPage />)
    const row = await rowOf('Other User')
    await userEvent.click(box(row, 'Admin'))
    expect(api.setRoles).not.toHaveBeenCalled()
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(api.setRoles).toHaveBeenCalledWith('u2', ['attendee', 'platform_admin']))
  })

  it('disables the row checkboxes until the first role change resolves', async () => {
    let resolve!: (u: AdminUser) => void
    vi.mocked(api.setRoles).mockReturnValue(new Promise<AdminUser>((r) => (resolve = r)))
    renderWithProviders(<AdminUsersPage />)
    const row = await rowOf('Other User')
    await userEvent.click(box(row, 'Organizer'))
    await waitFor(() => expect(box(row, 'Attendee')).toBeDisabled())
    expect(box(row, 'Organizer')).toBeDisabled()
    resolve(mk('u2', 'Other User', ['attendee', 'organizer']))
    await waitFor(() => expect(box(row, 'Attendee')).toBeEnabled())
    expect(box(row, 'Organizer')).toBeChecked()
  })

  it('keeps both rows right when two users change at once', async () => {
    vi.mocked(api.adminUsers).mockResolvedValueOnce({
      items: [mk('u2', 'Other User', ['attendee']), mk('u3', 'Third User', ['attendee'])],
      total: 2,
      limit: 25,
      offset: 0,
    })
    const done: Record<string, (u: AdminUser) => void> = {}
    vi.mocked(api.setRoles).mockImplementation((id) => new Promise<AdminUser>((r) => (done[id] = r)))
    renderWithProviders(<AdminUsersPage />)
    const x = await rowOf('Other User')
    const y = await rowOf('Third User')
    await userEvent.click(box(x, 'Organizer'))
    await userEvent.click(box(y, 'Organizer'))
    done.u2(mk('u2', 'Other User', ['attendee', 'organizer']))
    await waitFor(() => expect(box(x, 'Attendee')).toBeEnabled())
    expect(box(y, 'Attendee')).toBeDisabled()
    done.u3(mk('u3', 'Third User', ['attendee', 'organizer']))
    await waitFor(() => expect(box(y, 'Attendee')).toBeEnabled())
    expect(box(x, 'Organizer')).toBeChecked()
    expect(box(y, 'Organizer')).toBeChecked()
  })
})
