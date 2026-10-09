import { describe, it, expect } from 'vitest';
import {
  saveDraftFiles,
  loadDraftFiles,
  clearDraftFiles,
} from '../../src/lib/photoDraftStorage.js';

describe('photoDraftStorage', () => {
  it('handles environment gracefully when indexedDB is undefined without crashing', async () => {
    // En entornos SSR o Node sin IndexedDB mockeado, las funciones deben retornar valores seguros
    const saved = await saveDraftFiles('test', []);
    expect(saved).toBe(true);

    const loaded = await loadDraftFiles('test');
    expect(Array.isArray(loaded)).toBe(true);

    const cleared = await clearDraftFiles('test');
    expect(typeof cleared === 'boolean').toBe(true);
  });
});
