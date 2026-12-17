import { Component, type ErrorInfo, type ReactNode } from "react"
import { AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Shows a recoverable message instead of a blank screen when a page throws while rendering. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Page crashed:", error, info.componentStack)
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    // navigating to another page clears the error
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
        <AlertTriangle className="h-8 w-8 text-danger" />
        <div>
          <h2 className="text-lg font-semibold">This page stopped working</h2>
          <p className="mt-1 max-w-md text-base text-ink-3">{this.state.error.message}. Reload to try again; other pages still work.</p>
        </div>
        <Button onClick={() => window.location.reload()}>Reload page</Button>
      </div>
    )
  }
}
