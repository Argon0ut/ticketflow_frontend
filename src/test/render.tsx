import { render, type RenderResult } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'

import { I18nProvider } from '../i18n/I18nProvider'

// Renders `ui` under an English I18nProvider and a MemoryRouter. Auth is not
// provided: tests mock `../auth/context` `useAuth` themselves.
export function renderWithProviders(
  ui: ReactElement,
  opts: { route?: string; path?: string } = {},
): RenderResult {
  localStorage.setItem('biletflow.locale', 'en')
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={[opts.route ?? '/']}>
        <Routes>
          <Route path={opts.path ?? '*'} element={ui} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  )
}
