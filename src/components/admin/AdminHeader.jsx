import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, DollarSign, Bot, LayoutGrid, LogOut, Trash2 } from 'lucide-react';

export default function AdminHeader({
  welcomeName = 'Administrador',
  onOpenReport,
  onOpenRateConfig,
  onOpenAgentConfig,
  onOpenCarouselConfig,
  onOpenTrash,
  onLogout,
}) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <section className="glass-panel relative z-30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-5 px-3.5 py-2.5 sm:px-6 sm:py-5 lg:py-6">
      <div className="flex items-center justify-between sm:justify-start gap-2.5 sm:gap-3 w-full sm:w-auto min-w-0">
        <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
          {/* Hamburger menu */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="flex flex-col justify-center gap-1 sm:gap-1.5 rounded-lg sm:rounded-xl p-1.5 sm:p-2.5 hover:bg-slate-100 dark:hover:bg-dm-800 transition-colors border border-transparent hover:border-slate-200 dark:hover:border-dm-700 cursor-pointer"
              title="Menú administrativo"
              aria-label="Abrir menú administrativo"
            >
              <span className="h-0.5 w-4 sm:w-6 rounded bg-slate-950 dark:bg-white" />
              <span className="h-0.5 w-4 sm:w-6 rounded bg-slate-950 dark:bg-white" />
              <span className="h-0.5 w-4 sm:w-6 rounded bg-slate-950 dark:bg-white" />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                <div className="absolute left-0 mt-2 z-50 w-64 rounded-2xl bg-white dark:bg-dm-950 py-2 shadow-2xl ring-1 ring-slate-900/10 dark:ring-white/10 border border-slate-100 dark:border-dm-800 backdrop-blur-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (onOpenReport) onOpenReport();
                      else navigate('/admin/report');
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
                    <DollarSign className="w-4 h-4 text-slate-400 dark:text-dm-400" />
                    Cotización del Dólar
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (onOpenAgentConfig) onOpenAgentConfig();
                      else navigate('/admin/asesor');
                    }}
                    className="flex items-center gap-2.5 w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <Bot className="w-4 h-4 text-slate-400 dark:text-dm-400" />
                    CentroAI (Asesor IA)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (onOpenCarouselConfig) onOpenCarouselConfig();
                      else navigate('/admin/carrusel');
                    }}
                    className="flex items-center gap-2.5 w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <LayoutGrid className="w-4 h-4 text-slate-400 dark:text-dm-400" />
                    Configurar Carrusel
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenTrash?.();
                    }}
                    className="flex items-center gap-2.5 w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 text-slate-400 dark:text-dm-400" />
                    Papelera de reciclaje
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="min-w-0">
            <h1 className="font-['Fraunces'] text-sm sm:text-2xl lg:text-3xl font-semibold text-slate-950 dark:text-white truncate leading-tight sm:leading-normal">
              Bienvenido, {welcomeName}
            </h1>
          </div>
        </div>

        {/* Botón Cerrar sesión en mobile (en la misma barra) */}
        <div className="sm:hidden shrink-0">
          <button
            type="button"
            onClick={onLogout}
            className="btn-secondary inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium cursor-pointer"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut className="w-3 h-3" />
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
