import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    // Keep the console useful for debugging without leaking user data.
    console.error('FountHW render error:', error, info?.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div className="auth-wrap">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <div className="brand-mark" style={{ margin: '0 auto 14px' }} aria-hidden="true">F</div>
          <h2 style={{ marginBottom: 8 }}>Something went wrong</h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: 20, lineHeight: 1.6 }}>
            The screen hit an unexpected error. Reload to try again. If it keeps
            happening, sign out and back in.
          </p>
          <div className="hstack" style={{ justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={() => window.location.reload()}>
              Reload
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => {
                localStorage.clear()
                window.location.reload()
              }}
            >
              Clear cache
            </button>
          </div>
        </div>
      </div>
    )
  }
}
