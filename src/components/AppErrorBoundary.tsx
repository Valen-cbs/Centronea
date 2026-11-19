import { Component } from 'react';
import type { ErrorInfo, PropsWithChildren } from 'react';

type BoundaryState = { hasError: boolean; message: string };

export default class AppErrorBoundary extends Component<PropsWithChildren, BoundaryState> {
  state: BoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || 'La aplicación falló al iniciar.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('AppErrorBoundary', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-slate-50 dark:bg-dm-950 px-4 py-16 flex items-center justify-center">
          <div className="mx-auto max-w-2xl w-full rounded-3xl border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-dm-900 p-8 shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-rose-600 dark:text-rose-400">
              Error de inicio
            </p>
            <h1 className="mt-3 text-3xl font-bold text-slate-950 dark:text-white">
              La página no pudo cargarse correctamente
            </h1>
            <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-dm-300">
              {this.state.message}
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/';
                }}
                className="btn-primary"
              >
                Volver al inicio
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
