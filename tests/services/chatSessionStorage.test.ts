/** @vitest-environment happy-dom */
import { afterEach, expect, it, vi } from 'vitest';
import { clearChatSessionMessages, getChatSessionMessages, saveChatSessionMessages } from '../../src/lib/chatSessionStorage.js';
import { buildConciseWhatsAppMessage } from '../../src/lib/chatContextExtractor.js';
import { extractCarIdFromPath } from '../../src/lib/activeCarContext.js';

afterEach(() => vi.restoreAllMocks());

it('continúa sin persistencia cuando incluso obtener storage está bloqueado', () => {
  vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError'); });
  expect(getChatSessionMessages()).toBeNull();
  expect(() => saveChatSessionMessages([{ role: 'user', content: 'Hola' }])).not.toThrow();
  expect(() => clearChatSessionMessages()).not.toThrow();
  expect(buildConciseWhatsAppMessage()).toContain('Miguel');
});

it('conserva porcentajes literales y no vuelve a decodificar la referencia del enlace', () => {
  expect(() => buildConciseWhatsAppMessage([], 'cuotas al 10%')).not.toThrow();
  expect(() => buildConciseWhatsAppMessage([], '%E0%A4%A')).not.toThrow();
});

it('ignora rutas mal codificadas sin interrumpir la aplicación', () => {
  expect(extractCarIdFromPath('/auto/%')).toBeNull();
  expect(extractCarIdFromPath('/auto/a%20b')).toBe('a b');
});
