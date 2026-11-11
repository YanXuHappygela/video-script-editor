import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * A render error used to leave an empty page behind. The recording never leaves
 * the machine, so the only sane recovery is a reload with a readable message.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[VideoScriptEditor] editor crashed', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash">
        <div className="crash-card">
          <div className="crash-title">The editor hit a problem</div>
          <p className="crash-body">
            The video never left your machine, so nothing was uploaded. Reloading starts a clean
            session — the recording can be imported again in a few steps.
          </p>
          <pre className="crash-detail">{error.message || String(error)}</pre>
          <div className="crash-actions">
            <button
              className="btn secondary"
              onClick={() => this.setState({ error: null })}
              type="button"
            >
              Try again
            </button>
            <button className="btn primary" onClick={() => window.location.reload()} type="button">
              Reload the editor
            </button>
          </div>
        </div>
      </div>
    );
  }
}
