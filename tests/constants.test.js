import { describe, it, expect } from 'vitest';
import {
  MIGUEL_WHATSAPP_PHONE,
  DEFAULT_PAGE_SIZE,
  MAX_CAR_PHOTOS,
  buildWhatsAppUrl,
} from '../shared/constants.js';

describe('shared/constants.js', () => {
  it('defines domain standard constants', () => {
    expect(MIGUEL_WHATSAPP_PHONE).toBe('5493624966677');
    expect(DEFAULT_PAGE_SIZE).toBe(12);
    expect(MAX_CAR_PHOTOS).toBe(50);
  });

  describe('buildWhatsAppUrl', () => {
    it('generates base wa.me url when no text is passed', () => {
      const url = buildWhatsAppUrl();
      expect(url).toBe('https://wa.me/5493624966677');
    });

    it('cleans non-digit characters in phone and encodes text message', () => {
      const url = buildWhatsAppUrl({
        phone: '+54 9 362 496-6677',
        text: 'Hola, ¿sigue disponible el auto?',
      });

      expect(url).toBe('https://wa.me/5493624966677?text=Hola%2C%20%C2%BFsigue%20disponible%20el%20auto%3F');
    });
  });
});
