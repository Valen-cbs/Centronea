import { useCallback, useEffect, useRef } from 'react';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import type { CatalogVersion } from '../types/catalog.js';

// Sólo se reintenta una discrepancia conocida, nunca se sondea el catálogo.
// 4 minutos cubren TTL local + Edge; el segundo intento deja terminar el SWR.
const RETRY_DELAYS = [240_000, 5_000];

interface RetryState {
  version: string | null;
  attempts: number;
  timer: ReturnType<typeof setTimeout> | null;
}

export function useCatalogRevalidation(refetch: () => unknown, requestKey: string) {
  const refetchRef = useRef(refetch);
  refetchRef.current = refetch;
  const retry = useRef<RetryState>({ version: null, attempts: 0, timer: null });

  const reset = useCallback(() => {
    if (retry.current.timer !== null) clearTimeout(retry.current.timer);
    retry.current = { version: null, attempts: 0, timer: null };
  }, []);

  useEffect(() => {
    reset();
    return reset;
  }, [requestKey, reset]);

  const observe = useCallback((actual?: CatalogVersion | null, expected?: CatalogVersion | null) => {
    if (!isCatalogVersionBehind(actual, expected)) {
      reset();
      return;
    }
    if (retry.current.version !== String(expected)) {
      reset();
      retry.current.version = String(expected);
    }
    const state = retry.current;
    if (state.timer || state.attempts >= RETRY_DELAYS.length) return;
    state.timer = setTimeout(() => {
      state.timer = null;
      state.attempts += 1;
      refetchRef.current?.();
    }, RETRY_DELAYS[state.attempts]);
  }, [reset]);

  return { observe, reset };
}
