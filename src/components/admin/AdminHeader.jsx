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
    <section className="glass-panel relative z-30 flex flex-col gap-5 px-6 py-7 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-start gap-4">
        {/* Hamburger menu */}
        <div className="relative mt-1">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex flex-col justify-center gap-1.5 rounded-xl p-2.5 hover:bg-slate-100 dark:hover:bg-dm-800 transition-colors border border-transparent hover:border-slate-200 dark:hover:border-dm-700"
            title="Menú administrativo"
            aria-label="Abrir menú administrativo"
          >
            <span className="h-0.5 w-6 rounded bg-slate-950 dark:bg-white" />
            <span className="h-0.5 w-6 rounded bg-slate-950 dark:bg-white" />
            <span className="h-0.5 w-6 rounded bg-slate-950 dark:bg-white" />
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
                  className="flex items-center gap-2.5 w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors"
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
                  className="flex items-center gap-2.5 w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors"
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
                  className="flex items-center gap-2.5 w-full text-left px-4 py-2.5 text-sm font-semibold text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 transition-colors"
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
                  className="flex items-center gap-2.5 w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <LayoutGrid className="w-4 h-4 text-slate-400 dark:text-dm-400" />
                  Configurar Carrusel
                </button>
              </div>
            </>
          )}
        </div>

        <div>
          <span className="inline-flex rounded-full bg-slate-200 dark:bg-dm-800 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-800 dark:text-dm-300">
            Gestión privada
          </span>
          <h1 className="mt-4 font-['Fraunces'] text-4xl font-semibold text-slate-950 dark:text-white">
            Bienvenido, {welcomeName}
          </h1>
        </div>
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="btn-secondary inline-flex items-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        Cerrar sesión
      </button>
    </section>
  );
}
