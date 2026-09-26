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

describe('chatContextExtractor Unit Tests', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  describe('DEFAULT_MIGUEL_MESSAGE Invariants', () => {
    it('matches the official default message and character length constraint (~109 chars)', () => {
      expect(DEFAULT_MIGUEL_MESSAGE).toBe(
        'Hola Miguel, estuve consultando con CentroAI en la web de Centronea y me gustaría hacerte una consulta directa.'
      );
      expect(DEFAULT_MIGUEL_MESSAGE.length).toBe(111);
    });

    it('returns DEFAULT_MIGUEL_MESSAGE when no messages or only initial message are present', () => {
      expect(buildConciseWhatsAppMessage([])).toBe(DEFAULT_MIGUEL_MESSAGE);
      expect(buildConciseWhatsAppMessage(null)).toBe(DEFAULT_MIGUEL_MESSAGE);
      expect(
        buildConciseWhatsAppMessage([
          { role: 'assistant', content: '¡Hola! Soy CentroAI 🚗🤖 ¿En qué te puedo orientar?' },
        ])
      ).toBe(DEFAULT_MIGUEL_MESSAGE);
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
  });

  describe('Explicit Ref Parameter Support', () => {
    it('handles explicit ref parameter gracefully', () => {
      const result = buildConciseWhatsAppMessage([], 'permuta 208 por Corolla');
      expect(result).toContain('permuta 208 por Corolla');
      expect(result.length).toBeLessThanOrEqual(135);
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
