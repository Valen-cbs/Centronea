import { EventEmitter } from 'node:events';
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ chat: vi.fn(), speech: vi.fn(), log: vi.fn(), limit: vi.fn() }));
vi.mock('../../api/_services/chatService.js', () => ({
  processChatStream: mocks.chat, ChatServiceError: class extends Error {},
}));
vi.mock('../../api/_services/speechService.js', () => ({ synthesizeSpeech: mocks.speech }));
vi.mock('../../api/_repositories/chatLogsRepository.js', () => ({ saveChatLog: mocks.log }));
vi.mock('../../api/_lib/rateLimiter.js', () => ({ enforceRateLimit: mocks.limit, getClientIp: () => '127.0.0.1' }));
vi.mock('../../api/_lib/agentPrompt.js', () => ({ auditResponseIntegrity: () => ({ riskFlag: false, reason: [] }) }));
vi.mock('@vercel/functions', () => ({ waitUntil: vi.fn() }));
import chat from '../../api/chat.js';
import tts from '../../api/tts.js';

function response() {
  return Object.assign(new EventEmitter(), {
    headers: {}, chunks: [], statusCode: 200, headersSent: false, writableEnded: false,
    setHeader(key, value) { this.headers[key] = value; },
    write(chunk) { this.headersSent = true; this.chunks.push(chunk); return true; },
    end(chunk) { if (chunk) this.chunks.push(chunk); this.writableEnded = true; this.emit('close'); },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; this.end(); return this; },
    destroy(error) { this.destroyed = true; this.error = error; this.emit('close'); },
  });
}
const request = { method: 'POST', headers: {}, body: { messages: [{ role: 'user', content: 'Hola' }], sessionId: 'test' } };
beforeEach(() => { vi.resetAllMocks(); mocks.log.mockResolvedValue(undefined); });

it('keeps chat headers, chunk order, final logging and iterator cleanup', async () => {
  const iterator = { next: vi.fn().mockResolvedValueOnce({ value: ' mundo', done: false }).mockResolvedValueOnce({ done: true }),
    return: vi.fn().mockResolvedValue({ done: true }) };
  mocks.chat.mockResolvedValue({ firstChunk: 'Hola', iterator, availableCars: [], successfulModelName: 'test-model' });
  const res = response();
  await chat(request, res);
  expect(res.chunks).toEqual(['Hola', ' mundo']);
  expect(res.headers['Content-Type']).toBe('text/plain; charset=utf-8');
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
  await chat(request, res);
  expect(res.chunks).toEqual(['Hola', '\n\n[La respuesta se interrumpió. Por favor reintentá tu consulta.]']);
  expect(mocks.log).not.toHaveBeenCalled();
  expect(res.listenerCount('close')).toBe(0);
});

it.each(['GET', 'POST'])('keeps the %s audio contract and releases the response listener', async (method) => {
  const bytes = Buffer.from([1, 2, 3]);
  mocks.speech.mockImplementation(async function* () { yield bytes; });
  const res = response();
  await tts({ method, headers: {}, query: { text: 'Hola' }, body: { text: 'Hola' } }, res);
  expect(res.headers['Content-Type']).toBe('audio/mpeg');
  expect(res.chunks).toEqual([bytes]);
  expect(res.writableEnded).toBe(true);
  expect(res.listenerCount('close')).toBe(0);
});

it('keeps a 503 JSON response for audio failure before streaming starts', async () => {
  mocks.speech.mockReturnValue({
    [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error('provider failed')) }),
  });
  const res = response();
  await tts({ method: 'POST', headers: {}, body: { text: 'Hola' } }, res);
  expect(res.statusCode).toBe(503);
  expect(res.body).toEqual({ error: 'No se pudo generar el audio de voz.' });
  expect(res.listenerCount('close')).toBe(0);
});
