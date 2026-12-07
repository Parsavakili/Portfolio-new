import React from 'react';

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
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const isFa =
        typeof document !== 'undefined' &&
        document.documentElement.lang === 'fa';
      return (
        <div
          dir={isFa ? 'rtl' : 'ltr'}
          className="flex min-h-screen items-center justify-center bg-[#060b16] p-6 text-slate-100"
        >
          <div className="w-full max-w-md border border-rose-500/40 bg-[#0a1326] p-6">
            <h1 className="text-lg font-bold text-white">
              {isFa ? 'خطایی رخ داد' : 'Something went wrong'}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {isFa
                ? 'بارگذاری این بخش با مشکل مواجه شد. صفحه را مجدداً بارگذاری کنید.'
                : 'A rendering error occurred. Reload the page to continue.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="inline-flex items-center justify-center border border-slate-700 bg-[#050914] px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-[#22d3ee] hover:text-[#22d3ee]"
              >
                {isFa ? 'تلاش مجدد' : 'Try Again'}
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center justify-center bg-[#22d3ee] px-4 py-2 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300"
              >
                {isFa ? 'بارگذاری مجدد صفحه' : 'Reload Page'}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
