import type { FormEvent } from 'react';
import { Search, X, Mic, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useVoiceInput } from '../hooks/useVoiceInput.js';

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia(query).matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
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
    form: 'group relative mx-auto block w-full max-w-2xl xl:max-w-3xl 2xl:max-w-4xl',
    icon: 'text-slate-400 dark:text-dm-400 stroke-[2.2] transition-colors group-focus-within:text-accent-500 dark:group-focus-within:text-accent-400',
    input:
      'search-input h-11 sm:h-12 w-full rounded-xl sm:rounded-2xl border border-slate-200/90 dark:border-dm-700/80 bg-white/95 dark:bg-dm-900/90 pl-9 sm:pl-10 xl:pl-12 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-dm-400 placeholder:text-[13.5px] sm:placeholder:text-sm shadow-xs outline-none transition-all hover:border-slate-300 dark:hover:border-dm-600 focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20 dark:focus:border-accent-400 dark:focus:ring-accent-500/20',
    clearButton:
      'inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg sm:rounded-xl text-slate-400 hover:text-slate-700 dark:text-dm-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-dm-800 transition focus:outline-none touch-manipulation',
  },
  admin: {
    form: 'group relative w-full',
    icon: 'text-slate-400 dark:text-dm-400 stroke-[2.2] transition-colors group-focus-within:text-accent-500',
    input:
      'search-input admin-input admin-search-input w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 pl-9 sm:pl-10 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-dm-400 shadow-xs outline-none transition focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20 dark:focus:border-accent-400',
    clearButton:
      'inline-flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:text-dm-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-dm-800 transition focus:outline-none touch-manipulation',
  },
};

function mergeClasses(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

export default function SearchBar({
  value = '',
  onSearch,
  id = 'search-input',
  label = 'Buscar vehículos',
  placeholder = 'Buscar por marca, modelo o año...',
  placeholderMobile = 'Marca, modelo o año...',
  variant = 'catalog',
  enableVoice = false,
  className = '',
  inputClassName = '',
  iconClassName = '',
  clearButtonClassName = '',
}: {
  value?: string;
  onSearch?: (value: string) => void;
  id?: string;
  label?: string;
  placeholder?: string;
  placeholderMobile?: string;
  variant?: keyof typeof SEARCH_BAR_STYLES;
  enableVoice?: boolean;
  className?: string;
  inputClassName?: string;
  iconClassName?: string;
  clearButtonClassName?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const preVoiceValueRef = useRef('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTranscriptRef = useRef('');
  const [draftValue, setDraftValue] = useState(value);
  const isMobile = useMediaQuery('(max-width: 640px)');
  const styles = SEARCH_BAR_STYLES[variant] ?? SEARCH_BAR_STYLES.catalog;
  const hasDraftValue = draftValue.length > 0;

  const {
    isListening,
    isProcessing: isVoiceProcessing,
    errorMessage: voiceError,
    startListening,
    stopListening,
    cancelListening,
  } = useVoiceInput({
    scrollRef: inputRef,
    onTranscript: (text) => {
      const cleanText = text || '';
      setDraftValue(cleanText);
      lastTranscriptRef.current = cleanText;

      // Pausa natural tras dictar: ejecuta la búsqueda al terminar la frase sin cortar al usuario mientras habla
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        if (isListening) {
          stopListening(false);
        }
        const trimmed = lastTranscriptRef.current.trim();
        if (trimmed) {
          onSearch?.(trimmed);
        }
      }, 1500);
    },
    onStop: () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      setDraftValue((current) => {
        if (!current && preVoiceValueRef.current) {
          return preVoiceValueRef.current;
        }
        return current;
      });
    },
  });

  // Limpieza del temporizador al desmontar
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const currentPlaceholder = isListening
    ? 'Escuchando voz...'
    : isVoiceProcessing
    ? 'Buscando...'
    : voiceError
    ? voiceError
    : isMobile
    ? placeholderMobile
    : placeholder;

  useEffect(() => {
    if (!isListening) {
      setDraftValue(value ?? '');
    }
  }, [value, isListening]);

  const commitSearch = () => {
    const nextValue = draftValue.trim();
    setDraftValue(nextValue);
    onSearch?.(nextValue);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    if (isListening) {
      stopListening(false);
    }
    commitSearch();
  };

  const handleClear = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    if (isListening) {
      cancelListening?.();
    }
    preVoiceValueRef.current = '';
    lastTranscriptRef.current = '';
    setDraftValue('');
    onSearch?.('');
    inputRef.current?.focus();
  };

  const handleToggleVoice = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    if (isListening) {
      stopListening(false);
      const clean = (lastTranscriptRef.current || draftValue).trim();
      if (clean) {
        onSearch?.(clean);
      }
    } else {
      preVoiceValueRef.current = draftValue;
      lastTranscriptRef.current = '';
      setDraftValue('');
      startListening('');
    }
  };

  const showVoice = Boolean(enableVoice);

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className={mergeClasses(styles.form, className)}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>

      {/* Botón e icono de búsqueda a la izquierda */}
      <button
        type="submit"
        aria-label="Buscar"
        className="absolute left-2.5 sm:left-3 xl:left-4 top-1/2 -translate-y-1/2 inline-flex items-center justify-center p-1 rounded-lg text-slate-400 hover:text-accent-500 dark:text-dm-400 dark:hover:text-accent-400 transition-colors focus:outline-none focus:ring-2 focus:ring-accent-500/20 touch-manipulation z-10"
      >
        <Search className={mergeClasses('h-4 w-4 sm:h-4.5 sm:w-4.5 xl:h-5 xl:w-5 stroke-[2.2]', styles.icon, iconClassName)} />
      </button>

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
          showVoice && hasDraftValue
            ? 'pr-16 sm:pr-18'
            : showVoice || hasDraftValue
            ? 'pr-9 sm:pr-10'
            : 'pr-3 sm:pr-4',
          inputClassName
        )}
      />

      {showVoice && (
        <button
          type="button"
          onClick={handleToggleVoice}
          disabled={isVoiceProcessing}
          aria-label={isListening ? 'Detener dictado por voz' : 'Buscar por voz'}
          title={isListening ? 'Detener dictado por voz' : 'Buscar por voz'}
          className={mergeClasses(
            'absolute top-1/2 -translate-y-1/2 inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg sm:rounded-xl transition-all touch-manipulation z-10',
            hasDraftValue ? 'right-9 sm:right-10' : 'right-2 sm:right-2.5',
            isListening
              ? 'bg-rose-500 text-white shadow-sm shadow-rose-500/30 animate-pulse scale-105'
              : isVoiceProcessing
              ? 'bg-accent-500/20 text-accent-500'
              : 'text-slate-400 hover:text-accent-600 dark:hover:text-accent-400 hover:bg-slate-100 dark:hover:bg-dm-800'
          )}
        >
          {isVoiceProcessing ? (
            <Loader2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 animate-spin" />
          ) : (
            <Mic className="h-3.5 w-3.5 sm:h-4 sm:w-4 stroke-[2.2]" />
          )}
        </button>
      )}

      {hasDraftValue && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Borrar búsqueda"
          className={mergeClasses(
            'absolute right-2 sm:right-2.5 top-1/2 -translate-y-1/2 z-10',
            styles.clearButton,
            clearButtonClassName
          )}
        >
          <X className="h-3.5 w-3.5 sm:h-4 sm:w-4 stroke-[2.2]" />
        </button>
      )}
    </form>
  );
}
