import React, { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('ismutfagat ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#09090b] text-[#fafafa] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-white/15 bg-[#111113] rounded-xl p-6 space-y-4">
            <h1 className="font-display text-lg font-semibold">Something went wrong</h1>
            <p className="text-sm text-[#a1a1aa] break-words">
              {this.state.message.startsWith('{')
                ? 'A database permission or connection issue interrupted this view. Please reload and try again.'
                : this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 text-sm font-medium bg-[#fafafa] text-[#09090b] rounded-lg hover:bg-[#e4e4e7] transition-colors cursor-pointer"
            >
              Reload ismutfagat
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
