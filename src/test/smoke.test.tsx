import { screen } from '@testing-library/react'

import { Spinner } from '../components/ui'
import { renderWithProviders } from './render'

it('renders with providers', () => {
  renderWithProviders(<Spinner />)
  expect(screen.getByRole('status')).toBeInTheDocument()
})
