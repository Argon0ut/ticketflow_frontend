import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { ApiError } from '../api/client'
import { renderWithProviders } from '../test/render'
import { ConfirmAction } from './kit'
import { ErrorBox } from './ui'

beforeAll(() => {
  // jsdom does not implement the modal <dialog> methods.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
})

describe('ConfirmDialog via ConfirmAction', () => {
  it('has the title as its accessible name', async () => {
    renderWithProviders(<ConfirmAction label="Open" title="Sure?" variant="secondary" onConfirm={async () => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(screen.getByRole('dialog', { name: 'Sure?' })).toBeInTheDocument()
  })

  it('stays open on Esc while busy', async () => {
    renderWithProviders(<ConfirmAction label="Open" title="Sure?" onConfirm={() => new Promise<void>(() => {})} />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    const dialog = screen.getByRole('dialog', { name: 'Sure?' })
    const ev = new Event('cancel', { cancelable: true })
    fireEvent(dialog, ev)
    expect(ev.defaultPrevented).toBe(true)
    expect(dialog).toHaveAttribute('open')
  })

  it('shows the server message for an unknown error code', async () => {
    const fail = async () => {
      throw new ApiError('weird_code', 'Seat map locked', 409)
    }
    renderWithProviders(<ConfirmAction label="Open" title="Sure?" onConfirm={fail} />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Seat map locked'))
  })
})

describe('ErrorBox', () => {
  it('falls back to the generic message for HTTP nnn', () => {
    renderWithProviders(<ErrorBox error={new ApiError('weird', 'HTTP 500', 500)} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
  })

  it('adds field details to a validation error', () => {
    renderWithProviders(<ErrorBox error={new ApiError('validation_error', 'ends_at: must be after starts_at', 422)} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Please check the form. ends_at: must be after starts_at')
  })
})
