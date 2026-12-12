import React from 'react';

/**
 * ErrorBoundary: Catches unhandled React render errors and shows
 * a friendly TonyCV recovery screen instead of a blank page.
 */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Unhandled UI Error:', error, info.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[70vh] flex items-center justify-center px-4 py-16 bg-[#FBF6EF]">
          <div className="max-w-md w-full bg-white border border-[#101114]/10 rounded-3xl p-8 text-center shadow-[0_20px_50px_rgba(16,17,20,0.08)]">
            <div className="w-14 h-14 mx-auto mb-5 rounded-2xl bg-[#F8DCC7] text-[#C2561A] flex items-center justify-center font-display font-extrabold text-xl">
              500
            </div>
            <h2 className="font-display text-2xl font-extrabold text-[#101114] mb-2">
              Something went wrong
            </h2>
            <p className="text-[#525560] text-sm leading-relaxed mb-6">
              {this.state.error?.message || 'An unexpected UI error occurred. You can retry or return to the homepage.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={this.handleRetry}
                className="px-6 py-3 rounded-full bg-[#101114] hover:bg-[#3569F6] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Try Again
              </button>
              <a
                href="/"
                className="px-6 py-3 rounded-full bg-[#F5F3EF] hover:bg-[#E7EDFF] text-[#101114] text-sm font-semibold transition-colors"
              >
                Go Home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
