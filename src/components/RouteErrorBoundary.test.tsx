import { screen } from '@testing-library/react'

import { renderWithProviders } from '../test/render'
import { RouteErrorBoundary } from './RouteErrorBoundary'

function Broken(): never {
  throw new Error('Failed to fetch dynamically imported module')
}

it('shows a reload prompt instead of a blank app when a page fails to load', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  renderWithProviders(
    <RouteErrorBoundary>
      <Broken />
    </RouteErrorBoundary>,
  )
  expect(screen.getByRole('alert')).toHaveTextContent('This page could not be loaded')
  expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
})
