import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Ha ocurrido un error inesperado.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      let readable = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          readable = `${parsed.error}${parsed.path ? ` (${parsed.operationType ?? 'op'} en ${parsed.path})` : ''}`;
        }
      } catch {
        // plain string message
      }

      return (
        <div className="min-h-screen bg-[#FAF7EE] text-[#262626] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E4DDCB] rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-3 text-[#9E2A2B] mb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-xl font-semibold">Algo ha salido mal</h2>
            </div>
            <p className="text-sm text-[#57524A] leading-relaxed mb-5 break-words">{readable}</p>
            <button
              onClick={this.handleReload}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#FED560] text-[#262626] text-sm font-medium hover:bg-[#F2C541] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Recargar Caza del tesoro
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
