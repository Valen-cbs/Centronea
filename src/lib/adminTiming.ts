type AdminOperation = 'photo-prepare' | 'photo-upload' | 'vehicle-save' | 'inventory-revalidate' | 'queue-visible' | 'queue-confirm';

export function recordAdminOperation(operation: AdminOperation, start: number, elapsedMs?: number) {
  const clock = globalThis.performance;
  if (typeof clock?.measure !== 'function') return;
  const name = `centronea:admin:${operation}`;
  try {
    if (clock.getEntriesByName(name).length >= 100) clock.clearMeasures(name);
    clock.measure(name, { start, end: clock.now(), detail: elapsedMs === undefined ? undefined : { elapsedMs } });
  } catch { /* La medición es opcional en navegadores antiguos. */ }
}

// User Timing keeps these measurements local and exposes them in DevTools.
export async function measureAdminOperation<Result>(operation: AdminOperation, work: () => Promise<Result>) {
  const clock = globalThis.performance;
  const start = clock?.now();
  try {
    return await work();
  } finally {
    if (start !== undefined) recordAdminOperation(operation, start);
  }
}
