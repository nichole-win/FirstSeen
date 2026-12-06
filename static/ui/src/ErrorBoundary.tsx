import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * Catches render errors anywhere below it and shows them, instead of leaving a blank page
 * (React unmounts the whole tree on an uncaught render error).
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('FirstSeen UI crashed', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="page">
        <div className="card error" role="alert">
          <strong>Something went wrong in the page.</strong>
          <pre>{String(this.state.error.stack ?? this.state.error)}</pre>
          <button className="btn btn-small" onClick={() => this.setState({ error: undefined })}>Try again</button>
        </div>
      </main>
    );
  }
}
