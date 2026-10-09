/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  getFormDraftKey,
  saveCarFormDraft,
  loadCarFormDraft,
  clearCarFormDraft,
} from '../../src/lib/carFormDraft.js';

describe('carFormDraft', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('generates consistent keys for new and existing cars', () => {
    expect(getFormDraftKey()).toBe('centronea_car_form_draft_new');
    expect(getFormDraftKey(null)).toBe('centronea_car_form_draft_new');
    expect(getFormDraftKey('car-123')).toBe('centronea_car_form_draft_car-123');
  });

  it('saves and loads form draft correctly', () => {
    const draftValues = {
      marca: 'Toyota',
      modelo: 'Hilux SRV',
      anio: '2022',
      precio: '35000',
    };

    saveCarFormDraft(null, draftValues);
    const loaded = loadCarFormDraft(null);

    expect(loaded).toEqual(draftValues);
  });

  it('returns null if no draft exists', () => {
    expect(loadCarFormDraft('non-existent')).toBeNull();
  });

  it('clears draft properly', () => {
    saveCarFormDraft('car-99', { marca: 'Ford', modelo: 'Ranger' });
    expect(loadCarFormDraft('car-99')).not.toBeNull();

    clearCarFormDraft('car-99');
    expect(loadCarFormDraft('car-99')).toBeNull();
  });

  it('handles invalid JSON in localStorage gracefully without throwing', () => {
    window.localStorage.setItem('centronea_car_form_draft_corrupt', '{bad json');
    expect(loadCarFormDraft('corrupt')).toBeNull();
  });
});
