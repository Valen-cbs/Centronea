import React from 'react';
import { ArrowLeft, Sparkles, Save, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

export default function AdminCarouselHeader({
  handleBack,
  handleSave,
  isSaving,
  isDirty,
  saveStatus,
  statusMessage,
}) {
  return (
    <>
      {/* 
        ============================================================
        CABECERA MÓVIL (sm:hidden)
        Directa, compacta, con botón Volver y Guardar.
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

        <div className="flex items-center gap-1.5 min-w-0">
          <h1 className="text-xs font-bold text-slate-900 dark:text-white truncate">
            Configurar Carrusel
          </h1>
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
          <p className="mt-1.5 text-sm text-slate-600 dark:text-dm-400">
            Elegí entre 3 y 5 vehículos para la selección principal (Ciclo 0) y supervisá la rotación horaria de 24 horas del carrusel de inicio.
          </p>
        </div>

        <div className="flex items-center gap-3">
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

      {/* Avisos de Estado / Feedback */}
      {saveStatus === 'error' && (
        <div className="flex items-center gap-2 p-3 sm:p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/40 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
          <span>{statusMessage}</span>
        </div>
      )}

      {saveStatus === 'success' && (
        <div className="flex items-center gap-2 p-3 sm:p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/40 text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle className="w-4 h-4 shrink-0 text-emerald-500" />
          <span>{statusMessage}</span>
        </div>
      )}
    </>
  );
}
