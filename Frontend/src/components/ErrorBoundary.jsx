import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Intentionally suppress raw stack traces in the client UI
  }

  handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-6">
          <div className="jg-card max-w-md w-full p-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-[var(--danger-bg)] border border-[var(--danger-border)] text-[var(--danger)] flex items-center justify-center font-mono text-lg font-bold">
              !
            </div>
            <h1 className="font-editorial text-3xl text-[var(--text-primary)]">
              Something went wrong
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              The page encountered an unexpected error. Your saved workspace data is safe in SQLite.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <button type="button" onClick={this.handleReload} className="jg-btn-primary text-xs px-5 py-2.5">
                Reload page
              </button>
              <a href="/" className="jg-btn-secondary text-xs px-5 py-2.5">
                Back to home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
