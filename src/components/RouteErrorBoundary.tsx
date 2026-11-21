import { Component, type ReactNode } from 'react'
import { useLocation } from 'react-router'

import { useI18n } from '../i18n/context'
import { Button } from './ui'

// A lazy page whose chunk failed to load (e.g. after a redeploy) would
// otherwise unmount the whole app. Show a reload prompt instead; navigating
// elsewhere clears it without remounting the layout.
type Props = { pathname: string; children: ReactNode }
type State = { failed: boolean; pathname: string }

class Boundary extends Component<Props, State> {
  state: State = { failed: false, pathname: this.props.pathname }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.pathname !== state.pathname ? { failed: false, pathname: props.pathname } : null
  }

  render() {
    return this.state.failed ? <LoadFailed /> : this.props.children
  }
}

function LoadFailed() {
  const { t } = useI18n()
  return (
    <div role="alert" className="mx-auto max-w-md space-y-3 py-16 text-center">
      <p>{t('error.pageLoad')}</p>
      <Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>
    </div>
  )
}

export function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <Boundary pathname={pathname}>{children}</Boundary>
}
