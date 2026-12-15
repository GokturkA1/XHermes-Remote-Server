import React from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = { error: null };

  public static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  public render() {
    if (this.state.error) {
      return (
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 24 }}>
          <div className="panel-card form-stack" style={{ maxWidth: 520, padding: 20 }}>
            <h3 style={{ margin: 0, color: 'var(--error)' }}>UI Render Error</h3>
            <pre style={{ margin: 0, fontFamily: 'var(--mono)', fontSize: 12, whiteSpace: 'pre-wrap', color: 'var(--muted)' }}>
              {this.state.error.message}
            </pre>
            <div>
              <button type="button" onClick={() => this.setState({ error: null })}>
                Recover View
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
