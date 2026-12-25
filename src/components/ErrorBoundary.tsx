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
      message: error?.message || 'Terjadi kendala tak terduga saat memuat data.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('PAYUIN ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F9F7] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E2E7E0] rounded-xl p-8">
            <h2 className="text-xl font-bold text-[#17211B] mb-2">
              Terjadi Kendala Aplikasi
            </h2>
            <p className="text-sm text-[#526058] mb-5 leading-relaxed">
              Sistem menangkap kesalahan saat mengakses layanan. Silakan muat ulang halaman atau coba kembali beberapa saat lagi.
            </p>
            <div className="text-xs font-mono bg-[#F3F5F2] text-[#3A4740] p-3 rounded-lg overflow-x-auto mb-6">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#146C43] hover:bg-[#0F5534] rounded-lg transition-colors cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
