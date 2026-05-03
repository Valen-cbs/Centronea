import { Component } from 'react';

export default class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'La aplicacion fallo al iniciar.',
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('AppErrorBoundary', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-slate-50 px-4 py-16">
          <div className="mx-auto max-w-2xl rounded-3xl border border-rose-200 bg-white p-8 shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-rose-600">
              Error de inicio
            </p>
            <h1 className="mt-3 text-3xl font-semibold text-slate-950">
              La pagina no pudo cargarse correctamente
            </h1>
            <p className="mt-4 text-sm leading-7 text-slate-600">
              {this.state.message}
            </p>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
