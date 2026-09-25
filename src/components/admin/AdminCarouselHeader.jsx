import React from 'react';
import { ArrowLeft, Sparkles, Save, Loader2, HelpCircle } from 'lucide-react';

export default function AdminCarouselHeader({
  handleBack,
  handleSave,
  isSaving,
  isDirty,
  onOpenHelp,
}) {
  return (
    <>
      {/* 
        ============================================================
        CABECERA MÓVIL (sm:hidden)
        Directa, compacta, con botón Volver, Ayuda y Guardar.
        ============================================================
      */}
      <header className="sm:hidden sticky top-2 z-20 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/95 dark:bg-dm-900/90 border border-slate-200/80 dark:border-white/10 shadow-sm backdrop-blur">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-dm-200 shadow-xs hover:bg-slate-100 dark:hover:bg-dm-700 active:scale-95 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-500 dark:text-dm-400" />
          <span>Volver</span>
        </button>

        <div className="flex items-center gap-1 min-w-0">
          <h1 className="text-xs font-bold text-slate-900 dark:text-white truncate">
            Configurar Carrusel
          </h1>
          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="¿Cómo funciona el carrusel?"
            title="¿Cómo funciona el carrusel?"
            className="p-1 rounded-md text-slate-400 dark:text-dm-400 hover:text-accent-500 dark:hover:text-accent-400 active:scale-95 transition cursor-pointer shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
          {isDirty && (
            <span
              title="Tenés cambios sin guardar"
              className="inline-flex h-2 w-2 rounded-full bg-amber-500 animate-pulse shrink-0"
            />
          )}
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="inline-flex items-center gap-1 rounded-lg bg-accent-500 px-3 py-1 text-xs font-semibold text-white dark:text-dm-950 shadow-xs hover:bg-accent-600 active:scale-95 transition disabled:opacity-50 cursor-pointer"
        >
          {isSaving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          <span>{isSaving ? 'Guardando' : 'Guardar'}</span>
        </button>
      </header>

      {/* 
        ============================================================
        CABECERA DESKTOP (PC / Tablet)
        Elegante, espaciosa, con tipografía editorial.
        ============================================================
      */}
      <section className="hidden sm:flex glass-panel flex-col gap-4 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-accent-500/10 text-accent-600 dark:text-accent-400">
              <Sparkles className="w-5 h-5" />
            </span>
            <h1 className="font-['Fraunces'] text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
              Configurar Carrusel
            </h1>
            {isDirty && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                Cambios sin guardar
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenHelp}
            className="btn-secondary inline-flex items-center gap-1.5 cursor-pointer text-xs sm:text-sm py-2 px-3.5"
            title="Conocé cómo funciona el mecanismo de rotación"
          >
            <HelpCircle className="w-4 h-4 text-slate-500 dark:text-dm-400" />
            <span>¿Cómo funciona?</span>
          </button>
          <button
            type="button"
            onClick={handleBack}
            className="btn-secondary cursor-pointer"
          >
            Volver
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white dark:text-dm-950 shadow-md shadow-accent-500/20 active:scale-95 transition disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{isSaving ? 'Guardando...' : 'Guardar'}</span>
          </button>
        </div>
      </section>
    </>
  );
}
