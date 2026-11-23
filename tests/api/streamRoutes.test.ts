import { invokeApiRoute } from '../helpers/http.js';
import type { OutgoingHttpHeaders } from 'node:http';
import { EventEmitter } from 'node:events';
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ chat: vi.fn(), speech: vi.fn(), log: vi.fn(), limit: vi.fn() }));
vi.mock('../../api/_services/chatService.js', () => ({
  processChatStream: mocks.chat,
  logChatInteraction: mocks.log,
  ChatServiceError: class extends Error {},
}));
vi.mock('../../api/_services/speechService.js', () => ({ synthesizeSpeech: mocks.speech }));
vi.mock('../../api/_lib/rateLimiter.js', () => ({ enforceRateLimit: mocks.limit, getClientIp: () => '127.0.0.1' }));
vi.mock('../../api/_lib/agentPrompt.js', () => ({ auditResponseIntegrity: () => ({ riskFlag: false, reason: [] }) }));
vi.mock('@vercel/functions', () => ({ waitUntil: vi.fn() }));
import chat from '../../api/chat.js';
import tts from '../../api/tts.js';

function response() {
  const events = new EventEmitter();
  return Object.assign(events, {
    headers: {} as OutgoingHttpHeaders, chunks: [] as (string | Buffer)[],
    body: undefined as unknown, destroyed: false, error: undefined as Error | undefined, statusCode: 200, headersSent: false, writableEnded: false,
    setHeader(key: string, value: OutgoingHttpHeaders[string]) { this.headers[key] = value; },
    getHeader(key: string) { return this.headers[key]; },
    write(chunk: string | Buffer) { this.headersSent = true; this.chunks.push(chunk); return true; },
    end(chunk?: string | Buffer) { if (chunk) this.chunks.push(chunk); this.writableEnded = true; events.emit('close'); },
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; this.writableEnded = true; events.emit('close'); return this; },
    destroy(error?: Error) { this.destroyed = true; this.error = error; events.emit('close'); },
  });
}
const request = { method: 'POST', headers: {}, body: { messages: [{ role: 'user', content: 'Hola' }], sessionId: 'test' } };
beforeEach(() => { vi.resetAllMocks(); mocks.log.mockResolvedValue(undefined); });

it('keeps chat headers, chunk order, final logging and iterator cleanup', async () => {
  const iterator = { next: vi.fn().mockResolvedValueOnce({ value: ' mundo', done: false }).mockResolvedValueOnce({ done: true }),
    return: vi.fn().mockResolvedValue({ done: true }) };
  mocks.chat.mockResolvedValue({ firstChunk: 'Hola', iterator, availableCars: [], successfulModelName: 'test-model', contextMs: 12 });
  const res = response();
  await invokeApiRoute(chat, request, res);
  expect(res.chunks).toEqual(['Hola', ' mundo']);
  expect(res.headers['Content-Type']).toBe('text/plain; charset=utf-8');
  expect(res.headers['Server-Timing']).toMatch(/^chat-first-text;dur=\d+, chat-context;dur=12$/);
  expect(res.headers['Cache-Control']).toBe('no-store, no-transform');
  expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({ aiResponse: 'Hola mundo', sessionId: 'test' }));
  expect(iterator.return).toHaveBeenCalledOnce();
  expect(res.listenerCount('close')).toBe(0);
});

it('keeps the interruption message when the chat provider fails after its first chunk', async () => {
  mocks.chat.mockResolvedValue({ firstChunk: 'Hola', iterator: {
    next: vi.fn().mockRejectedValue(new Error('provider failed')), return: vi.fn(),
  }, availableCars: [] });
  const res = response();
  await invokeApiRoute(chat, request, res);
  expect(res.chunks).toEqual(['Hola', '\n\n[La respuesta se interrumpió. Por favor reintentá tu consulta.]']);
  expect(mocks.log).not.toHaveBeenCalled();
  expect(res.listenerCount('close')).toBe(0);
});

it.each(['GET', 'POST'])('keeps the %s audio contract and releases the response listener', async (method) => {
  const bytes = Buffer.from([1, 2, 3]);
  mocks.speech.mockImplementation(async function* () { yield bytes; });
  const res = response();
  await invokeApiRoute(tts, { method, headers: {}, query: { text: 'Hola' }, body: { text: 'Hola' } }, res);
  expect(res.headers['Content-Type']).toBe('audio/mpeg');
  expect(res.chunks).toEqual([bytes]);
  expect(res.writableEnded).toBe(true);
  expect(res.listenerCount('close')).toBe(0);
});

it.each([
  ['GET', 'Miguel, tu teléfono es 3624000000.'],
  ['GET', '[Hola](https://example.com/datos-personales)'],
  ['POST', 'Hola'],
])('keeps %s speech private for text outside the public GET allowlist', async (method, text) => {
  mocks.speech.mockImplementation(async function* () { yield Buffer.from([1]); });
  const res = response();
  await invokeApiRoute(tts, { method, headers: {}, query: { text }, body: { text } }, res);
  expect(res.headers['Cache-Control']).toBe('private, no-store');
  expect(res.chunks).toHaveLength(1);
});

it('allows shared GET caching only for an exact generic phrase', async () => {
  mocks.speech.mockImplementation(async function* () { yield Buffer.from([1]); });
  const res = response();
  await invokeApiRoute(tts, { method: 'GET', headers: {}, query: { text: 'Hola' } }, res);
  expect(res.headers['Cache-Control']).toBe('public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800');
});

it.each(['GET', 'POST'])('keeps %s audio failures private before streaming starts', async (method) => {
  mocks.speech.mockReturnValue({
    [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error('provider failed')) }),
  });
  const res = response();
  await invokeApiRoute(tts, { method, headers: {}, query: { text: 'Hola' }, body: { text: 'Hola' } }, res);
  expect(res.statusCode).toBe(503);
  expect(res.body).toEqual({ error: 'No se pudo generar el audio de voz.' });
  expect(res.headers['Cache-Control']).toBe('private, no-store');
  expect(res.listenerCount('close')).toBe(0);
});
