import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info.componentStack);
  }

  private handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  override render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let cleanMessage = this.state.message;
    try {
      const parsed = JSON.parse(cleanMessage) as { error?: string; operationType?: string };
      if (parsed && typeof parsed.error === 'string') {
        cleanMessage = `${parsed.operationType ? `[${parsed.operationType}] ` : ''}${parsed.error}`;
      }
    } catch {
      // keep raw message
    }

    return (
      <div className="min-h-screen bg-[var(--background)] text-[var(--text-primary)] flex items-center justify-center p-6">
        <div className="max-w-md w-full surface-panel p-7 shadow-[var(--shadow-lg)] space-y-5">
          <div className="w-10 h-10 rounded-[var(--radius-md)] bg-[var(--danger)]/10 border border-[var(--danger)]/25 flex items-center justify-center text-[var(--danger)]">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              Something interrupted the workspace
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed break-words">
              {cleanMessage}
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleReload}
            className="btn-primary"
          >
            <RotateCcw className="w-4 h-4" />
            Reload App
          </button>
        </div>
      </div>
    );
  }
}
