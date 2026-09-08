import { useState } from 'react';
import { FileText, DollarSign, Bot, LayoutGrid, LogOut } from 'lucide-react';

export default function AdminHeader({
  welcomeName = 'Administrador',
  onOpenReport,
  onOpenRateConfig,
  onOpenAgentConfig,
  onOpenCarouselConfig,
  onLogout,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <section className="glass-panel relative z-30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-5 px-4 py-3.5 sm:px-6 sm:py-5 lg:py-6">
      <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto min-w-0">
        <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
          {/* Hamburger menu */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="flex flex-col justify-center gap-1 sm:gap-1.5 rounded-xl p-2 sm:p-2.5 hover:bg-slate-100 dark:hover:bg-dm-800 transition-colors border border-transparent hover:border-slate-200 dark:hover:border-dm-700 cursor-pointer"
              title="Menú administrativo"
              aria-label="Abrir menú administrativo"
            >
              <span className="h-0.5 w-5 sm:w-6 rounded bg-slate-950 dark:bg-white" />
              <span className="h-0.5 w-5 sm:w-6 rounded bg-slate-950 dark:bg-white" />
              <span className="h-0.5 w-5 sm:w-6 rounded bg-slate-950 dark:bg-white" />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                <div className="absolute left-0 mt-2 z-50 w-64 rounded-2xl bg-white dark:bg-dm-950 py-2 shadow-2xl ring-1 ring-slate-900/10 dark:ring-white/10 border border-slate-100 dark:border-dm-800 backdrop-blur-lg">
                  <div className="px-4 py-2 border-b border-slate-100 dark:border-dm-800/80">
                    <p className="text-[11px] font-semibold text-slate-400 dark:text-dm-400 uppercase tracking-wider">
                      Configuraciones
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenReport?.();
                    }}
                    className="flex items-center gap-2.5 w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-slate-400 dark:text-dm-400" />
                    Ver Informe
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenRateConfig?.();
                    }}
                    className="flex items-center gap-2.5 w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <DollarSign className="w-4 h-4 text-emerald-500" />
                    Cotización del Dólar
                  </button>

                  <div className="my-1 border-t border-slate-100 dark:border-dm-800/80" />

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAgentConfig?.();
                    }}
                    className="flex items-center gap-2.5 w-full text-left px-4 py-2.5 text-sm font-semibold text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 transition-colors cursor-pointer"
                  >
                    <Bot className="w-4 h-4 text-sky-500" />
                    <span>CentroAI (Asesor IA)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenCarouselConfig?.();
                    }}
                    className="flex items-center gap-2.5 w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <LayoutGrid className="w-4 h-4 text-slate-400 dark:text-dm-400" />
                    Configurar Carrusel
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="min-w-0">
            <span className="inline-flex rounded-full bg-slate-200 dark:bg-dm-800 px-2.5 py-0.5 text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-dm-300">
              Gestión privada
            </span>
            <h1 className="mt-0.5 sm:mt-1 font-['Fraunces'] text-lg sm:text-2xl lg:text-3xl font-semibold text-slate-950 dark:text-white truncate">
              Bienvenido, {welcomeName}
            </h1>
          </div>
        </div>

        {/* Botón Cerrar sesión en mobile (en la misma barra) */}
        <div className="sm:hidden shrink-0">
          <button
            type="button"
            onClick={onLogout}
            className="btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium cursor-pointer"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Salir</span>
          </button>
        </div>
      </div>

      {/* Botón Cerrar sesión en tablets y desktop */}
      <div className="hidden sm:flex items-center shrink-0">
        <button
          type="button"
          onClick={onLogout}
          className="btn-secondary inline-flex items-center gap-2 text-xs sm:text-sm px-3.5 py-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </section>
  );
}
