import { useState } from 'react';

export default function AdminHeader({
  welcomeName = 'Administrador',
  onOpenReport,
  onOpenRateConfig,
  onOpenCarouselConfig,
  onLogout,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <section className="glass-panel flex flex-col gap-5 px-6 py-7 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-start gap-4">
        {/* Hamburger menu */}
        <div className="relative mt-1">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex flex-col justify-center gap-1 rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-dm-800 transition-colors"
            title="Menú administrativo"
          >
            <span className="h-1 w-6 rounded bg-slate-950 dark:bg-white" />
            <span className="h-1 w-6 rounded bg-slate-950 dark:bg-white" />
            <span className="h-1 w-6 rounded bg-slate-950 dark:bg-white" />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
              <div className="absolute left-0 mt-2 z-50 w-52 rounded-2xl bg-white dark:bg-dm-950 py-2 shadow-xl ring-1 ring-slate-900/5 dark:ring-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenReport?.();
                  }}
                  className="block w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  Ver Informe
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenRateConfig?.();
                  }}
                  className="block w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  Cotización del Dólar
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-dm-800" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenCarouselConfig?.();
                  }}
                  className="block w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-50 dark:hover:bg-dm-900 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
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
          <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600 dark:text-dm-400">
            Desde aquí puedes crear, editar y eliminar vehículos, además de gestionar sus fotografias del catalogo.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="btn-secondary"
      >
        Cerrar sesión
      </button>
    </section>
  );
}
