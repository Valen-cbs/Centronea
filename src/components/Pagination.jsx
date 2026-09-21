import { useMemo } from 'react';

/**
 * Calculates sliding window of visible page numbers.
 */
export function getVisiblePageNumbers(currentPage, totalPages, maxVisible = 5) {
  if (totalPages <= maxVisible) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const halfWindow = Math.floor(maxVisible / 2);
  const startPage = Math.max(1, Math.min(currentPage - halfWindow, totalPages - maxVisible + 1));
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
  maxVisiblePages = 5,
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
    ? 'flex flex-col gap-3 border-t border-slate-100 dark:border-dm-800 bg-white/80 dark:bg-dm-900/60 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between'
    : 'flex flex-col items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white/80 dark:border-dm-800 dark:bg-dm-900/60 px-4 py-3 shadow-sm lg:flex-row';

  const btnPrevClass = isTable
    ? 'btn-secondary h-9 px-3 text-xs touch-manipulation active:scale-95'
    : 'btn-secondary h-10 px-4 text-sm touch-manipulation active:scale-95';

  const btnNextClass = isTable
    ? 'btn-secondary h-9 px-3 text-xs touch-manipulation active:scale-95'
    : 'btn-secondary h-10 px-4 text-sm touch-manipulation active:scale-95';

  const numberBtnBaseClass = isTable
    ? 'inline-flex h-9 min-w-9 items-center justify-center rounded-xl px-2.5 text-xs font-semibold transition focus:outline-none focus:ring-4 touch-manipulation active:scale-95'
    : 'inline-flex h-10 min-w-10 items-center justify-center rounded-2xl px-3 text-sm font-semibold transition focus:outline-none focus:ring-4 touch-manipulation active:scale-95';

  return (
    <nav
      aria-label="Paginación"
      className={`${containerClasses} ${className}`.trim()}
    >
      <p className="text-sm font-medium text-slate-600 dark:text-dm-300">
        Página <span className="font-semibold text-slate-900 dark:text-white">{page}</span> de{' '}
        <span className="font-semibold text-slate-900 dark:text-white">{totalPages}</span>
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          disabled={isPrevDisabled}
          onClick={() => onPageChange?.(page - 1)}
          className={btnPrevClass}
        >
          Anterior
        </button>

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

        <button
          type="button"
          disabled={isNextDisabled}
          onClick={() => onPageChange?.(page + 1)}
          className={btnNextClass}
        >
          Siguiente
        </button>
      </div>
    </nav>
  );
}
