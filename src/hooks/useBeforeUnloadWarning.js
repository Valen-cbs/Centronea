import { useCallback, useEffect, useRef } from 'react';

/** Aviso nativo para recarga/cierre. Un descarte explícito permite una sola salida. */
export function useBeforeUnloadWarning(enabled) {
  const allowNext = useRef(false);
  useEffect(() => {
    allowNext.current = false;
    if (!enabled) return;
    const warn = event => {
      if (allowNext.current) { allowNext.current = false; return; }
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [enabled]);
  return useCallback(() => { allowNext.current = true; }, []);
}
