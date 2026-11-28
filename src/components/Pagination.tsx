import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Calculates sliding window of visible page numbers.
 */
export function getVisiblePageNumbers(currentPage: number, totalPages: number, maxVisible = 5) {
  const size = Math.min(totalPages, Math.max(1, Math.min(5, maxVisible)));
  const offset = size > 3 ? Math.floor(size / 2) : 0;
  const first = Math.max(1, Math.min(currentPage - offset, totalPages - size + 1));
  return Array.from({ length: size }, (_, index) => first + index);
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
}: {
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  loading?: boolean;
  hasMore?: boolean;
  variant?: 'catalog' | 'table';
  className?: string;
  maxVisiblePages?: number;
}) {
  if (totalPages <= 1) return null;
  const numbers = getVisiblePageNumbers(page, totalPages, maxVisiblePages);
  const control = 'inline-flex h-10 min-w-8 items-center justify-center gap-1 rounded-lg px-1.5 text-sm font-semibold tabular-nums touch-manipulation hover:bg-slate-100 dark:hover:bg-dm-800 focus-visible:outline-accent-500';
  const surface = variant === 'table' ? 'border-t' : 'rounded-2xl border';
  return (
    <nav aria-label="Paginación" className={`grid grid-cols-[auto_1fr_auto] items-center gap-y-1 border-slate-200 bg-white px-2 py-2 text-slate-700 dark:border-dm-800 dark:bg-dm-900 dark:text-dm-200 sm:flex sm:gap-2 ${surface} ${className}`}>
      <p aria-live="polite" className="col-start-2 row-start-1 text-center text-xs tabular-nums sm:mr-auto">Página {page} de {totalPages}</p>
      <button type="button" aria-label="Anterior" disabled={loading || page <= 1}
        className={`${control} col-start-1 row-start-1 disabled:opacity-35`} onClick={() => onPageChange?.(page - 1)}>
        <ChevronLeft size={16} /><span>Anterior</span>
      </button>
      <div className="col-span-3 row-start-2 flex justify-center">
        {numbers[0] > 1 && <button type="button" title="Primera página" aria-label="Primera página"
          disabled={loading} className={control} onClick={() => onPageChange?.(1)}>…</button>}
        {numbers.map(number => <button key={number} type="button" aria-current={number === page ? 'page' : undefined}
          disabled={loading || number === page} onClick={() => onPageChange?.(number)}
          className={`${control} aria-[current=page]:bg-slate-900 aria-[current=page]:text-white dark:aria-[current=page]:bg-accent-400 dark:aria-[current=page]:text-dm-950`}>{number}</button>)}
        {numbers[numbers.length - 1] < totalPages && <button type="button" title="Última página" aria-label="Última página"
          disabled={loading} className={control} onClick={() => onPageChange?.(totalPages)}>…</button>}
      </div>
      <button type="button" aria-label="Siguiente" disabled={loading || page >= totalPages || hasMore === false}
        className={`${control} col-start-3 row-start-1 disabled:opacity-35`} onClick={() => onPageChange?.(page + 1)}>
        <span>Siguiente</span><ChevronRight size={16} />
      </button>
    </nav>
  );
}
