import {Component, ErrorInfo, ReactNode} from 'react';
import {reportRuntimeError} from '../lib/analytics';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Chaso ErrorBoundary caught error:', error, info);
    reportRuntimeError(`ErrorBoundary: ${error.message || 'Render error'}`);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="text-xl font-semibold text-[#3B2A20]">Something went wrong</h1>
          <p className="mt-2 text-sm text-[#5E564D]">
            Chaso hit a display or data error. Please refresh the page to continue.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 min-h-[42px] rounded-lg bg-[#3B2A20] px-5 py-2 text-sm font-medium text-[#EFEAE0] hover:bg-[#4F392C]"
          >
            Reload page
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
