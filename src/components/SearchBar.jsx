import { Search, X, Mic, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useVoiceInput } from '../hooks/useVoiceInput.js';

function useMediaQuery(query) {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(query);
    setMatches(media.matches);
    const listener = () => setMatches(media.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [query]);

  return matches;
}

const SEARCH_BAR_STYLES = {
  catalog: {
    form: 'group relative mx-auto block w-full max-w-2xl',
    icon: 'pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-900 dark:text-white stroke-[2.2] transition-colors group-focus-within:text-accent-600 dark:group-focus-within:text-accent-400',
    input:
      'h-14 w-full rounded-full border border-slate-300 bg-white pl-14 pr-14 text-base text-slate-900 placeholder:text-slate-500 shadow-md shadow-slate-900/5 backdrop-blur transition-all hover:border-slate-400 hover:shadow-lg focus:border-accent-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-accent-500/20 dark:border-dm-700 dark:bg-dm-900/80 dark:text-white dark:placeholder:text-dm-400 dark:hover:border-dm-600 dark:focus:border-accent-400 dark:focus:bg-dm-900 dark:focus:ring-accent-500/20',
    searchButton:
      'absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-900 dark:text-white transition-colors hover:bg-slate-100 hover:text-black dark:hover:bg-dm-800 dark:hover:text-accent-400 focus:outline-none focus:ring-2 focus:ring-accent-400 sm:h-11 sm:w-11',
    clearButton:
      'absolute right-14 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-900 dark:text-white transition-colors hover:bg-slate-100 hover:text-black dark:hover:bg-dm-800 dark:hover:text-white focus:outline-none focus:ring-2 focus:ring-accent-400 duration-200 sm:h-11 sm:w-11 sm:right-16',
  },
  admin: {
    form: 'group relative w-full',
    icon: 'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-900 dark:text-white stroke-[2.2] transition-colors group-focus-within:text-accent-500 sm:left-4',
    input:
      'h-10 w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-12 text-sm text-slate-900 placeholder:text-slate-500 outline-none transition focus:border-accent-500 focus:ring-4 focus:ring-accent-500/20 dark:border-dm-700 dark:bg-dm-950 dark:text-white dark:placeholder:text-dm-400 dark:focus:border-accent-400 dark:focus:ring-accent-500/20 sm:h-12 sm:rounded-2xl sm:pl-12 sm:pr-14',
    searchButton:
      'absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-900 dark:text-white transition-colors hover:bg-slate-100 hover:text-black dark:hover:bg-dm-800 dark:hover:text-accent-400 focus:outline-none focus:ring-2 focus:ring-accent-400 active:bg-slate-200 sm:right-2 sm:h-8 sm:w-8',
    clearButton:
      'absolute right-9 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-900 dark:text-white transition hover:bg-slate-100 hover:text-black dark:hover:bg-dm-800 dark:hover:text-white focus:outline-none focus:ring-2 focus:ring-accent-400 sm:right-11 sm:h-8 sm:w-8',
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
  enableVoice = false,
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

  const {
    isListening,
    isProcessing: isVoiceProcessing,
    isSupported: isVoiceSupported,
    startListening,
    stopListening,
  } = useVoiceInput({
    onTranscript: (text) => {
      setDraftValue(text);
      onSearch?.(text);
    },
  });

  const currentPlaceholder = isListening
    ? 'Escuchando voz...'
    : isVoiceProcessing
    ? 'Procesando con IA...'
    : isMobile
    ? placeholderMobile
    : placeholder;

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
    if (isListening) {
      stopListening(false);
    }
    commitSearch();
  };

  const handleClear = () => {
    setDraftValue('');
    onSearch?.('');
    inputRef.current?.focus();
  };

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className={mergeClasses(styles.form, className)}
    >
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
        enterKeyHint="search"
        className={mergeClasses(
          styles.input,
          variant === 'catalog'
            ? (enableVoice && isVoiceSupported && hasDraftValue ? 'pr-36 sm:pr-40' : hasDraftValue || (enableVoice && isVoiceSupported) ? 'pr-28 sm:pr-32' : '')
            : (enableVoice && isVoiceSupported && hasDraftValue ? 'pr-28 sm:pr-32' : hasDraftValue || (enableVoice && isVoiceSupported) ? 'pr-20 sm:pr-24' : ''),
          inputClassName
        )}
      />

      <button
        type="submit"
        aria-label="Buscar"
        className={mergeClasses(styles.searchButton)}
      >
        <Search className={variant === 'catalog' ? 'h-5 w-5 stroke-[2.2]' : 'h-4 w-4 stroke-[2.2]'} />
      </button>

      {enableVoice && isVoiceSupported && (
        <button
          type="button"
          onClick={() => (isListening ? stopListening(false) : startListening(draftValue))}
          disabled={isVoiceProcessing}
          aria-label={isListening ? 'Detener dictado por voz' : 'Buscar por voz con IA'}
          title={isListening ? 'Detener dictado por voz' : 'Buscar por voz con IA'}
          className={`absolute ${
            variant === 'catalog'
              ? hasDraftValue ? 'right-24 sm:right-28' : 'right-14 sm:right-16'
              : hasDraftValue ? 'right-16 sm:right-18' : 'right-9 sm:right-10'
          } top-1/2 -translate-y-1/2 inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition-all ${
            isListening
              ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30 animate-pulse scale-105'
              : isVoiceProcessing
              ? 'bg-accent-500/20 text-accent-500'
              : 'text-slate-400 hover:text-accent-600 dark:hover:text-accent-400 hover:bg-slate-100 dark:hover:bg-dm-800'
          }`}
        >
          {isVoiceProcessing ? (
            <Loader2 className={variant === 'catalog' ? 'h-4 w-4 animate-spin' : 'h-3.5 w-3.5 animate-spin'} />
          ) : (
            <Mic className={variant === 'catalog' ? 'h-4 w-4 stroke-[2.2]' : 'h-3.5 w-3.5 stroke-[2.2]'} />
          )}
        </button>
      )}

      {hasDraftValue && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Borrar búsqueda"
          className={mergeClasses(styles.clearButton, clearButtonClassName)}
        >
          <X className={variant === 'catalog' ? 'h-4 w-4 stroke-[2.2]' : 'h-3 w-3 stroke-[2.2]'} />
        </button>
      )}
    </form>
  );
}
