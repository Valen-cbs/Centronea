import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

function useMediaQuery(query) {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(query);
    if (media.matches !== matches) {
      setMatches(media.matches);
    }

    const listener = () => setMatches(media.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [matches, query]);

  return matches;
}

const SEARCH_BAR_STYLES = {
  catalog: {
    form: 'group relative mx-auto block w-full max-w-2xl',
    icon: 'pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-brand-600',
    input:
      'h-14 w-full rounded-full border border-slate-200 bg-white/90 pl-14 pr-14 text-base text-slate-800 shadow-md shadow-slate-900/5 backdrop-blur transition-all hover:border-slate-300 hover:shadow-lg focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100',
    searchButton:
      'absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200 active:bg-brand-100 sm:h-11 sm:w-11',
    clearButton:
      'absolute right-14 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-200 duration-200 sm:h-11 sm:w-11 sm:right-16',
  },
  admin: {
    form: 'group relative w-full',
    icon: 'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-accent-500 sm:left-4',
    input:
      'h-10 w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-12 text-sm text-slate-800 outline-none transition focus:border-accent-400 focus:ring-4 focus:ring-accent-100 sm:h-12 sm:rounded-2xl sm:pl-12 sm:pr-14',
    searchButton:
      'absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-accent-50 hover:text-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-200 active:bg-accent-100 sm:right-2 sm:h-8 sm:w-8',
    clearButton:
      'absolute right-9 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-200 sm:right-11 sm:h-8 sm:w-8',
  },
};

function mergeClasses(...classes) {
  return classes.filter(Boolean).join(' ');
}

export default function SearchBar({
  value = '',
  onSearch,
  id = 'search-input',
  label = 'Buscar vehículos',
  placeholder = 'Buscar por marca, modelo o año...',
  placeholderMobile = 'Buscar',
  variant = 'catalog',
  className = '',
  inputClassName = '',
  iconClassName = '',
  clearButtonClassName = '',
}) {
  const inputRef = useRef(null);
  const [draftValue, setDraftValue] = useState(value);
  const isMobile = useMediaQuery('(max-width: 640px)');
  const styles = SEARCH_BAR_STYLES[variant] ?? SEARCH_BAR_STYLES.catalog;
  const hasDraftValue = draftValue.length > 0;
  const currentPlaceholder = isMobile ? placeholderMobile : placeholder;

  useEffect(() => {
    setDraftValue(value ?? '');
  }, [value]);

  const commitSearch = () => {
    const nextValue = draftValue.trim();

    setDraftValue(nextValue);
    onSearch?.(nextValue);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    commitSearch();
  };

  const handleClear = () => {
    setDraftValue('');
    onSearch?.('');
    inputRef.current?.focus();
  };

  const handleSearchClick = () => {
    commitSearch();
  };

  return (
    <form role="search" onSubmit={handleSubmit} className={mergeClasses(styles.form, className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>

      <Search className={mergeClasses(styles.icon, iconClassName)} />

      <input
        ref={inputRef}
        id={id}
        type="text"
        value={draftValue}
        onChange={(event) => setDraftValue(event.target.value)}
        placeholder={currentPlaceholder}
        autoComplete="off"
        className={mergeClasses(styles.input, inputClassName)}
      />

      <button
        type="button"
        onClick={handleSearchClick}
        aria-label="Buscar"
        className={mergeClasses(styles.searchButton)}
      >
        <Search className={variant === 'catalog' ? 'h-5 w-5' : 'h-4 w-4'} />
      </button>

      {hasDraftValue && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Borrar búsqueda"
          className={mergeClasses(styles.clearButton, clearButtonClassName)}
        >
          <X className={variant === 'catalog' ? 'h-4 w-4' : 'h-3 w-3'} />
        </button>
      )}
    </form>
  );
}
