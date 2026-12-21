import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw, Home, Send, CheckCircle2 } from 'lucide-react'
import { reportAutoError, submitUserFeedback } from '../../services/telemetryService'

interface Props {
  children: ReactNode
  fallback?: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
  reported: boolean
}

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null, reported: false }
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an unhandled error:', error, errorInfo)
    reportAutoError(
      'react_crash',
      error?.message || 'Unknown React render crash',
      errorInfo?.componentStack || error?.stack
    )
  }

  handleReload = () => {
    window.location.reload()
  }

  handleGoHome = () => {
    window.location.href = '/'
  }

  handleSendCrashFeedback = async () => {
    if (this.state.reported) return
    await submitUserFeedback({
      category: 'bug',
      severity: 'high',
      message: `[Auto Crash Report] ${this.state.error?.message || 'Screen interrupted unexpectedly'}`,
    })
    this.setState({ reported: true })
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback
      }

      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <div className="card p-6 max-w-md w-full text-center space-y-4 border border-destructive/30 bg-surface/80">
            <div className="w-12 h-12 rounded-2xl bg-destructive/10 border border-destructive/20 flex items-center justify-center mx-auto text-destructive">
              <AlertTriangle size={24} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Something interrupted the screen</h2>
              <p className="text-xs text-muted mt-1">
                {this.state.error?.message || 'A transient connection or rendering issue occurred.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                onClick={this.handleReload}
                className="btn-primary px-4 py-2 text-xs font-semibold flex items-center gap-1.5"
              >
                <RefreshCw size={14} />
                Refresh Page
              </button>
              <button
                onClick={this.handleGoHome}
                className="px-4 py-2 rounded-xl border border-border text-xs font-medium text-muted hover:text-white hover:bg-card transition-all flex items-center gap-1.5"
              >
                <Home size={14} />
                Back to Home
              </button>
              <button
                onClick={this.handleSendCrashFeedback}
                disabled={this.state.reported}
                className="px-4 py-2 rounded-xl border border-accent/40 text-xs font-medium text-accent hover:bg-accent/10 transition-all flex items-center gap-1.5 disabled:opacity-60"
              >
                {this.state.reported ? (
                  <>
                    <CheckCircle2 size={14} />
                    Reported
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    Report Issue
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
