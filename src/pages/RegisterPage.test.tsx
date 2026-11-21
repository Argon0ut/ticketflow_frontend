import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router'

import { renderWithProviders } from '../test/render'
import { RegisterPage } from './AuthPages'

const register = vi.fn()
vi.mock('../auth/context', () => ({
  useAuth: () => ({ user: null, register }),
}))

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>
}

it('goes straight to the next page after sign-up, without a check-your-email step', async () => {
  register.mockResolvedValue(undefined)
  renderWithProviders(
    <>
      <RegisterPage />
      <Where />
    </>,
    { route: '/register?next=/orders' },
  )
  await userEvent.type(screen.getByLabelText('Full name'), 'Aru Test')
  await userEvent.type(screen.getByLabelText('Email'), 'aru@example.com')
  await userEvent.type(screen.getByLabelText(/^Password/), 'secret-pass')
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }))

  await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/orders'))
  expect(register).toHaveBeenCalledWith(expect.objectContaining({ email: 'aru@example.com', locale: 'en' }))
  expect(screen.queryByText('Check your email')).not.toBeInTheDocument()
})
