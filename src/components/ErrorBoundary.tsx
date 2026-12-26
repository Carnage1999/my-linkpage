import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { captureUiException } from '../lib/sentry'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    captureUiException(error)
    console.error('Application error:', error, info.componentStack)
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <div className="crash-fallback">
        <div className="crash-fallback-copy">
          <h1>Something went wrong</h1>
          <p>
            The application encountered an unexpected error. Please try
            reloading the page.
          </p>
          <button
            type="button"
            className="reload-button press"
            onClick={() => window.location.reload()}
          >
            Reload Page
          </button>
        </div>
      </div>
    )
  }
}
