/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildConciseWhatsAppMessage,
  getChatSessionMessages,
  saveChatSessionMessages,
  clearChatSessionMessages,
  DEFAULT_MIGUEL_MESSAGE,
  CHAT_STORAGE_KEY,
} from '../../src/lib/chatContextExtractor.js';
import { saveCatalogSnapshot, clearCatalogSnapshot } from '../../src/lib/catalogCache.js';

describe('chatContextExtractor Unit Tests', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    clearCatalogSnapshot();
  });

  describe('DEFAULT_MIGUEL_MESSAGE Invariants', () => {
    it('matches the official default message and character length constraint (~71 chars)', () => {
      expect(DEFAULT_MIGUEL_MESSAGE).toBe(
        'Hola Miguel, te escribo desde la web de Centronea para hacerte una consulta.'
      );
      expect(DEFAULT_MIGUEL_MESSAGE.length).toBe(76);
    });

    it('returns DEFAULT_MIGUEL_MESSAGE when no messages or only initial message are present and no activeCar', () => {
      expect(buildConciseWhatsAppMessage([])).toBe(DEFAULT_MIGUEL_MESSAGE);
      expect(buildConciseWhatsAppMessage(null)).toBe(DEFAULT_MIGUEL_MESSAGE);
      expect(
        buildConciseWhatsAppMessage([
          { role: 'assistant', content: '¡Hola! Soy CentroAI 🚗🤖 ¿En qué te puedo orientar?' },
        ])
      ).toBe(DEFAULT_MIGUEL_MESSAGE);
    });

    it('uses activeCar when provided even if messages are empty or initial', () => {
      const activeCar = { id: 'car', marca: 'Toyota', modelo: 'Corolla XEI', anio: 2022 };
      const result = buildConciseWhatsAppMessage([], '', activeCar);
      expect(result).toBe('Hola Miguel, te escribo desde la web de Centronea: me interesa consultar por el Corolla XEI.');
    });
  });

  describe('Permuta Detection & Context Synthesis', () => {
    it('detects trade-in car (208) and catalog car (Corolla) keeping length under 130 chars', () => {
      const messages = [
        { role: 'assistant', content: '¡Hola! Soy CentroAI 🚗🤖' },
        { role: 'user', content: 'Hola, tengo un 208 para dar en permuta y me interesa el Corolla' },
        {
          role: 'assistant',
          content: 'El Toyota Corolla es una nave. Para evaluar tu 208, [Hablar con Miguel por WhatsApp](whatsapp:miguel)',
        },
      ];

      const result = buildConciseWhatsAppMessage(messages);
      expect(result).toContain('Miguel');
      expect(result).toContain('Corolla');
      expect(result).toContain('208');
      expect(result).toContain('permutar');
      expect(result.length).toBeGreaterThanOrEqual(75);
      expect(result.length).toBeLessThanOrEqual(130);
    });

    it('detects trade-in car when user says "mi gol en parte de pago"', () => {
      const messages = [
        { role: 'user', content: 'Toman mi Gol en parte de pago?' },
      ];

      const result = buildConciseWhatsAppMessage(messages);
      expect(result).toContain('Gol');
      expect(result).toContain('permuta');
      expect(result.length).toBeLessThanOrEqual(130);
    });

    it('detects catalog car with year (Corolla 2022) and user trade-in (208)', () => {
      const messages = [
        { role: 'user', content: 'Hola, quería consultar por el Corolla 2022' },
        { role: 'assistant', content: 'Está impecable, 30.000 km.' },
        { role: 'user', content: 'Aceptan permuta por un 208?' },
      ];

      const result = buildConciseWhatsAppMessage(messages);
      expect(result).toContain('Corolla 2022');
      expect(result).toContain('208');
      expect(result.length).toBeLessThanOrEqual(130);
    });

    it('dynamically extracts unlisted trade-in car (Corsa 2012) without hardcoded models dictionary', () => {
      const messages = [
        { role: 'user', content: 'Hola, tengo un Corsa 2012 para dar en permuta y me interesa el Corolla' },
      ];

      const result = buildConciseWhatsAppMessage(messages);
      expect(result).toBe('Hola Miguel, te escribo desde la web: me gustaría permutar mi Corsa 2012 por el Corolla.');
      expect(result.length).toBeLessThanOrEqual(130);
    });

    it('handles generic "¿Aceptan permutas?" inquiry without capturing "Permutas" as a car', () => {
      const messages = [
        { role: 'user', content: 'Hola, ¿aceptan permutas?' },
      ];

      const result = buildConciseWhatsAppMessage(messages);
      expect(result).not.toContain('mi Permutas');
      expect(result).toBe('Hola Miguel, te escribo desde la web de Centronea: quería consultar si toman usados en permuta.');
    });
  });

  describe('Financiación & Visitas Detection', () => {
    it('synthesizes financing inquiry with target car under 130 chars', () => {
      const messages = [
        { role: 'user', content: 'Quería ver la financiación del Cruze en cuotas fijas' },
      ];

      const result = buildConciseWhatsAppMessage(messages);
      expect(result).toContain('financiación del Cruze');
      expect(result).toContain('cuotas');
      expect(result.length).toBeLessThanOrEqual(130);
    });

    it('synthesizes visit / test drive intent with target car under 130 chars', () => {
      const messages = [
        { role: 'user', content: 'Quiero coordinar una visita para ir a ver el Cronos al local' },
      ];

      const result = buildConciseWhatsAppMessage(messages);
      expect(result).toContain('Cronos');
      expect(result).toContain('ir a verlo');
      expect(result.length).toBeLessThanOrEqual(130);
    });

    it('handles "¿Qué precio tiene el Cruze?" without capturing "Tiene Cruze"', () => {
      const messages = [
        { role: 'user', content: '¿Qué precio tiene el Cruze?' },
      ];

      const result = buildConciseWhatsAppMessage(messages);
      expect(result).not.toContain('Tiene Cruze');
      expect(result).toContain('el Cruze');
    });

    it('handles "¿Hacen algún descuento de contado por la Tracker?" without capturing "Contado"', () => {
      saveCatalogSnapshot([{ id: 'c-tracker', marca: 'Chevrolet', modelo: 'Tracker Premier', anio: 2021 }], 1);
      const messages = [
        { role: 'user', content: '¿Hacen algún descuento de contado por la Tracker?' },
      ];

      const result = buildConciseWhatsAppMessage(messages);
      expect(result).not.toContain('el Contado');
      expect(result).toContain('Tracker');
    });
  });

  describe('Explicit Ref Parameter Support', () => {
    it('handles explicit ref parameter gracefully with professional synthesis', () => {
      const result = buildConciseWhatsAppMessage([], 'permuta 208 por Corolla');
      expect(result).toContain('permutar');
      expect(result).toContain('208');
      expect(result).toContain('Corolla');
      expect(result.length).toBeLessThanOrEqual(130);
    });
  });

  describe('Full Catalog Model Resolution & Professional Permuta Synthesis', () => {
    it('resolves full model name "Captur Intens CVT" and generates professional permuta message', () => {
      saveCatalogSnapshot([{ id: 'c-captur', marca: 'Renault', modelo: 'Captur Intens CVT', anio: 2021 }], 1);
      const messages = [
        { role: 'user', content: 'Hola, quería consultar para permutar mi auto por la Captur' },
      ];

      const result = buildConciseWhatsAppMessage(messages);
      expect(result).toBe('Hola Miguel, te consulto desde la web por la Captur Intens CVT: quería consultar si toman mi usado en permuta.');
      expect(result.length).toBeLessThanOrEqual(130);
    });

    it('handles trade-in of 208 for Captur Intens CVT seamlessly under 130 chars', () => {
      saveCatalogSnapshot([{ id: 'c-captur', marca: 'Renault', modelo: 'Captur Intens CVT', anio: 2021 }], 1);
      const messages = [
        { role: 'user', content: 'Tengo un 208 y me gustaría permutar por la Captur' },
      ];

      const result = buildConciseWhatsAppMessage(messages);
      expect(result).toBe('Hola Miguel, te escribo desde la web: me gustaría permutar mi 208 por la Captur Intens CVT.');
      expect(result.length).toBeLessThanOrEqual(130);
    });

    it('resolves full catalog name even when passed through explicit ref', () => {
      saveCatalogSnapshot([{ id: 'c-captur', marca: 'Renault', modelo: 'Captur Intens CVT', descripcion: 'Hermosa SUV familiar', anio: 2021 }], 1);
      const result = buildConciseWhatsAppMessage([], 'permuta_captur');
      expect(result).toBe('Hola Miguel, te consulto desde la web por la Captur Intens CVT: quería consultar si toman mi usado en permuta.');
      expect(result.length).toBeLessThanOrEqual(130);
    });
  });

  describe('SessionStorage Management', () => {
    it('saves and reads chat session messages properly', () => {
      const sample = [
        { id: '1', role: 'user', content: 'Hola tengo un 208', extra: 'ignorar' },
        { id: '2', role: 'assistant', content: 'Buenísimo' },
      ];

      saveChatSessionMessages(sample);
      const stored = getChatSessionMessages();
      expect(stored).toEqual([
        { id: '1', role: 'user', content: 'Hola tengo un 208' },
        { id: '2', role: 'assistant', content: 'Buenísimo' },
      ]);

      clearChatSessionMessages();
      expect(getChatSessionMessages()).toBeNull();
      expect(window.sessionStorage.getItem(CHAT_STORAGE_KEY)).toBeNull();
    });

    it('uses stored session messages when no messages parameter is provided', () => {
      saveChatSessionMessages([
        { role: 'user', content: 'Quiero consultar por el Golf' },
      ]);

      const result = buildConciseWhatsAppMessage();
      expect(result).toContain('Golf');
      expect(result.length).toBeLessThanOrEqual(130);
    });
  });
});
