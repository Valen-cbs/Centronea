type AdminOperation = 'photo-prepare' | 'photo-upload' | 'vehicle-save';

// User Timing keeps these measurements local and exposes them in DevTools.
export async function measureAdminOperation<Result>(operation: AdminOperation, work: () => Promise<Result>) {
  const clock = globalThis.performance;
  const start = clock?.now();
  try {
    return await work();
  } finally {
    if (start !== undefined && typeof clock.measure === 'function') {
      const name = `centronea:admin:${operation}`;
      try {
        if (clock.getEntriesByName(name).length >= 100) clock.clearMeasures(name);
        clock.measure(name, { start, end: clock.now() });
      } catch { /* La medición es opcional en navegadores antiguos. */ }
    }
  }
}
