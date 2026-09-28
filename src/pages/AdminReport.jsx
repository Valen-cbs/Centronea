import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, BarChart3 } from 'lucide-react';

const DEFAULT_REPORT_URL = 'https://datastudio.google.com/embed/reporting/c6ccd471-cd01-4732-91d7-9d3dad3a9624/page/YagxF';

export default function AdminReport() {
  const navigate = useNavigate();
  const reportUrl = import.meta.env?.VITE_ADMIN_REPORT_URL || DEFAULT_REPORT_URL;
  const externalReportUrl = reportUrl.includes('/embed/reporting/')
    ? reportUrl.replace('/embed/reporting/', '/reporting/')
    : reportUrl.replace('/embed/', '/');

  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (isLoading) {
      const timer = setTimeout(() => setIsLoading(false), 6000);
      return () => clearTimeout(timer);
    }
  }, [isLoading]);

  return (
    <main className="admin-desktop-wide mx-auto w-full max-w-7xl px-2 sm:px-6 lg:px-8 py-2.5 sm:py-10 space-y-2.5 sm:space-y-8 xl:space-y-5">
      {/* 
        ============================================================
        CABECERA PARA MÓVIL (sm:hidden)
        Directa y clara: 'Volver al panel' y 'Ver completo'.
        ============================================================
      */}
      <header className="sm:hidden sticky top-2 z-20 flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/95 dark:bg-dm-900/90 border border-slate-200/80 dark:border-white/10 shadow-sm backdrop-blur">
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-dm-200 shadow-sm hover:bg-slate-100 dark:hover:bg-dm-700 active:scale-95 transition"
        >
          <ArrowLeft className="w-4 h-4 text-slate-500 dark:text-dm-400" />
          <span>Volver al panel</span>
        </button>

        <a
          href={externalReportUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold bg-accent-500/10 text-accent-600 dark:text-accent-400 hover:bg-accent-500/20 active:scale-95 transition"
          title="Abrir en pantalla completa"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Ver completo</span>
        </a>
      </header>

      {/* 
        ============================================================
        CABECERA DESKTOP (PC)
        Limpia, directa y sin exceso de badges o contexto innecesario.
        ============================================================
      */}
      <section className="hidden sm:flex glass-panel flex-col gap-4 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="btn-secondary inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            title="Volver al panel"
            aria-label="Volver al panel"
          >
            <ArrowLeft className="w-4 h-4 text-slate-500 dark:text-dm-400" />
            <span>Volver</span>
          </button>

          <div className="h-7 w-px bg-slate-200 dark:bg-dm-700 shrink-0" />

          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white truncate">
                Informe Administrativo
              </h1>
              <span className="p-2 rounded-xl bg-accent-500/10 text-accent-600 dark:text-accent-400 shrink-0">
                <BarChart3 className="w-5 h-5" />
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-dm-400 truncate">
              Estadísticas del catálogo de vehículos.
            </p>
          </div>
        </div>
      </section>

      {/* 
        ============================================================
        CONTENEDOR DEL REPORTE
        Sin cabeceras duplicadas intermedias; directo al contenido.
        ============================================================
      */}
      <section className="glass-panel overflow-hidden">
        <div className="relative w-full bg-slate-100 dark:bg-dm-900 h-[calc(100dvh-5rem)] min-h-[540px] sm:h-auto sm:min-h-[420px] sm:aspect-[16/10] lg:aspect-[16/9] xl:h-[calc(100dvh-13rem)] xl:min-h-[520px] xl:aspect-auto">
          {isLoading && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/80 dark:bg-dm-900/80 backdrop-blur-sm transition-opacity duration-300">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent-500 border-t-transparent" />
              <p className="text-xs font-medium text-slate-600 dark:text-dm-300">
                Cargando informe...
              </p>
            </div>
          )}

          <iframe
            title="Informe administrativo de Centronea"
            src={reportUrl}
            frameBorder="0"
            className="h-full w-full border-0"
            allowFullScreen
            loading="lazy"
            sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            onLoad={() => setIsLoading(false)}
          />
        </div>
      </section>
    </main>
  );
}
