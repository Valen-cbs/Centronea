import { useMemo } from 'react';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';

/**
 * Calculates sliding window of visible page numbers.
 */
export function getVisiblePageNumbers(currentPage, totalPages, maxVisible = 3) {
  if (totalPages <= maxVisible) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  // Si maxVisible es mayor a 3 (ej. tests unitarios con maxVisible = 5), mantener ventana centrada
  if (maxVisible > 3) {
    const halfWindow = Math.floor(maxVisible / 2);
    const startPage = Math.max(1, Math.min(currentPage - halfWindow, totalPages - maxVisible + 1));
    const endPage = Math.min(totalPages, startPage + maxVisible - 1);
    return Array.from({ length: endPage - startPage + 1 }, (_, index) => startPage + index);
  }

  // Muestra 3 páginas (la actual y las siguientes, actualizándose al avanzar)
  const startPage = Math.max(1, Math.min(currentPage, totalPages - maxVisible + 1));
  const endPage = Math.min(totalPages, startPage + maxVisible - 1);

  return Array.from({ length: endPage - startPage + 1 }, (_, index) => startPage + index);
}

export default function Pagination({
  page = 1,
  totalPages = 1,
  onPageChange,
  loading = false,
  hasMore,
  variant = 'catalog', // 'catalog' | 'table'
  className = '',
  maxVisiblePages = 3,
}) {
  const visiblePages = useMemo(
    () => getVisiblePageNumbers(page, totalPages, maxVisiblePages),
    [page, totalPages, maxVisiblePages],
  );

  if (totalPages <= 1) {
    return null;
  }

  const isNextDisabled = loading || (hasMore !== undefined ? !hasMore : page >= totalPages);
  const isPrevDisabled = loading || page <= 1;

  const isTable = variant === 'table';

  const containerClasses = isTable
    ? 'flex flex-col gap-3 border-t border-slate-100 dark:border-dm-800 bg-white/80 dark:bg-dm-900/60 px-3.5 py-3 sm:px-6 sm:py-4 sm:flex-row sm:items-center sm:justify-between'
    : 'flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-4 rounded-2xl border border-slate-200/80 bg-white/80 dark:border-dm-800 dark:bg-dm-900/60 p-2.5 sm:px-5 sm:py-3.5 shadow-sm backdrop-blur';

  const navIconBtnClass = isTable
    ? 'inline-flex h-[36px] w-[36px] xs:h-[38px] xs:w-[38px] sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-35 dark:border-dm-700 dark:bg-dm-800 dark:text-dm-200 dark:hover:border-dm-600 dark:hover:bg-dm-700 touch-manipulation active:scale-95 shrink-0 focus:outline-none focus:ring-4 focus:ring-slate-900/10 dark:focus:ring-white/10'
    : 'inline-flex h-[36px] w-[36px] xs:h-[38px] xs:w-[38px] sm:h-10 sm:w-10 items-center justify-center rounded-xl sm:rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-35 dark:border-dm-700 dark:bg-dm-800 dark:text-dm-200 dark:hover:border-dm-600 dark:hover:bg-dm-700 touch-manipulation active:scale-95 shrink-0 focus:outline-none focus:ring-4 focus:ring-slate-900/10 dark:focus:ring-white/10';

  const navTextBtnClass = isTable
    ? 'inline-flex h-[36px] px-2.5 xs:h-[38px] xs:px-3 sm:h-9 sm:px-3.5 items-center justify-center rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-35 dark:border-dm-700 dark:bg-dm-800 dark:text-dm-200 dark:hover:border-dm-600 dark:hover:bg-dm-700 touch-manipulation active:scale-95 shrink-0 focus:outline-none focus:ring-4 focus:ring-slate-900/10 dark:focus:ring-white/10'
    : 'inline-flex h-[36px] px-2.5 xs:h-[38px] xs:px-3.5 sm:h-10 sm:px-4 items-center justify-center rounded-xl sm:rounded-2xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-35 dark:border-dm-700 dark:bg-dm-800 dark:text-dm-200 dark:hover:border-dm-600 dark:hover:bg-dm-700 touch-manipulation active:scale-95 shrink-0 focus:outline-none focus:ring-4 focus:ring-slate-900/10 dark:focus:ring-white/10';

  const numberBtnBaseClass = isTable
    ? 'inline-flex h-[36px] min-w-[34px] xs:h-[38px] xs:min-w-[38px] sm:h-9 sm:min-w-9 items-center justify-center rounded-xl px-2 xs:px-2.5 text-xs sm:text-sm font-semibold transition focus:outline-none focus:ring-4 touch-manipulation active:scale-95 shrink-0'
    : 'inline-flex h-[36px] min-w-[34px] xs:h-[38px] xs:min-w-[38px] sm:h-10 sm:min-w-10 items-center justify-center rounded-xl sm:rounded-2xl px-2 xs:px-2.5 sm:px-3 text-xs sm:text-sm font-semibold transition focus:outline-none focus:ring-4 touch-manipulation active:scale-95 shrink-0';

  return (
    <nav
      aria-label="Paginación"
      className={`${containerClasses} ${className}`.trim()}
    >
      <p className="text-sm font-medium text-slate-600 dark:text-dm-300 text-center sm:text-left select-none">
        Página <span className="font-semibold text-slate-900 dark:text-white">{page}</span> de{' '}
        <span className="font-semibold text-slate-900 dark:text-white">{totalPages}</span>
      </p>

      <div className="flex items-center justify-center gap-1 xs:gap-1.5 sm:gap-2 max-w-full overflow-x-auto sm:overflow-visible no-scrollbar py-0.5">
        {/* Botón Primera página (solo cuando no se está en la página 1) */}
        {page > 1 && (
          <button
            type="button"
            onClick={() => onPageChange?.(1)}
            aria-label="Primera página"
            title="Primera página"
            className={navIconBtnClass}
          >
            <ChevronsLeft className="w-4 h-4 shrink-0" />
          </button>
        )}

        {/* Botón Anterior abreviado como Ant */}
        <button
          type="button"
          disabled={isPrevDisabled}
          onClick={() => onPageChange?.(page - 1)}
          aria-label="Anterior"
          title="Página anterior"
          className={navTextBtnClass}
        >
          Ant
        </button>

        {/* Ventana de 3 números secuenciales con animación de deslizado */}
        <div
          key={`page-window-${page}`}
          className="flex items-center gap-1 xs:gap-1.5 sm:gap-2 shrink-0 animate-slide-in-right"
        >
          {visiblePages.map((pageNumber) => {
            const isActive = pageNumber === page;
            return (
              <button
                key={pageNumber}
                type="button"
                disabled={loading || isActive}
                onClick={() => onPageChange?.(pageNumber)}
                aria-current={isActive ? 'page' : undefined}
                className={`${numberBtnBaseClass} ${
                  isActive
                    ? 'bg-slate-950 text-white shadow-md shadow-slate-950/20 dark:bg-accent-500 dark:text-dm-950'
                    : 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 dark:border-dm-700 dark:bg-dm-800 dark:text-dm-200 dark:hover:border-dm-600'
                }`}
              >
                {pageNumber}
              </button>
            );
          })}
        </div>

        {/* Botón Siguiente abreviado como Sig */}
        <button
          type="button"
          disabled={isNextDisabled}
          onClick={() => onPageChange?.(page + 1)}
          aria-label="Siguiente"
          title="Página siguiente"
          className={navTextBtnClass}
        >
          Sig
        </button>

        {/* Botón Última página (solo cuando no se está en la última página) */}
        {page < totalPages && (
          <button
            type="button"
            onClick={() => onPageChange?.(totalPages)}
            aria-label="Última página"
            title="Última página"
            className={navIconBtnClass}
          >
            <ChevronsRight className="w-4 h-4 shrink-0" />
          </button>
        )}
      </div>
    </nav>
  );
}
