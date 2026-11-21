import { screen } from '@testing-library/react'

import { renderWithProviders } from '../test/render'
import { Layout } from './Layout'
import { Pager, Tabs } from './kit'
import { PageTitle } from './ui'

vi.mock('../auth/context', () => ({
  useAuth: () => ({ user: null, logout: async () => {} }),
}))

describe('Layout language switcher', () => {
  it('marks each language button with its lang and localises the group label', () => {
    renderWithProviders(<Layout />)
    // One switcher in the desktop header row, one in the phone menu.
    const groups = screen.getAllByRole('group', { name: 'Language', hidden: true })
    expect(groups).toHaveLength(2)
    for (const group of groups) {
      const langs = Array.from(group.querySelectorAll('button')).map((b) => b.getAttribute('lang'))
      expect(langs).toEqual(['kk', 'ru', 'en'])
    }
  })
})

describe('localised aria labels', () => {
  it('Tabs nav and Pager arrows use translated names', () => {
    renderWithProviders(
      <>
        <Tabs items={[{ to: '/', label: 'A' }]} />
        <Pager total={50} offset={10} limit={10} onChange={() => {}} />
      </>,
    )
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled()
  })
})

describe('PageTitle', () => {
  it('renders a document title with the brand', () => {
    renderWithProviders(<PageTitle title="Events" />)
    expect(document.title).toBe('Events · BiletFlow')
  })
})
