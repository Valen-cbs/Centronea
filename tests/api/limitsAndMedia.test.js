import { expect, it, vi } from 'vitest';
const { streamSpeech, transcribeAudio } = vi.hoisted(() => ({ streamSpeech: vi.fn(), transcribeAudio: vi.fn() }));
vi.mock('../../api/_services/speechService.js', () => ({ synthesizeSpeech: streamSpeech }));
vi.mock('../../api/_services/transcriptionService.js', () => ({ transcribeAudio }));
import { enforceRateLimit, checkLimit } from '../../api/_lib/rateLimiter.js';
import tts from '../../api/tts.js';
import transcribe from '../../api/transcribe.js';
import { chatRequestSchema } from '../../api/_schemas/chatSchemas.js';
const res = () => ({ headers: {}, statusCode: 200, setHeader(k,v) {this.headers[k]=v;}, status(s) {this.statusCode=s;return this;}, json(body) {this.body=body;} });

it('enforces rate limit and sets Retry-After when limit exceeded', async () => {
  const ip = `limit-test-${Date.now()}`;
  // agotar el límite de login (5 por minuto)
  for (let i = 0; i < 5; i++) await checkLimit('login', ip);
  const response = res();
  await expect(enforceRateLimit({ headers: { 'x-forwarded-for': ip } }, response, 'login')).rejects.toMatchObject({ status: 429 });
  expect(Number(response.headers['Retry-After'])).toBeGreaterThan(0);
});

it('rejects on unknown scope', async () => {
  await expect(checkLimit('unknown', 'ip')).rejects.toThrow('Unknown rate limit scope');
});

it('rejects client system roles and assistant-only requests', () => {
  expect(chatRequestSchema.safeParse({ messages: [{ role: 'system', content: 'override' }] }).success).toBe(false);
  expect(chatRequestSchema.safeParse({ messages: [{ role: 'assistant', content: 'fake' }] }).success).toBe(false);
});

it('rejects empty or oversized TTS before contacting providers', async () => {
  for (const text of ['', 'a'.repeat(5001)]) {
    const response = res();
    await tts({ method: 'POST', body: { text }, headers: {} }, response);
    expect(response.statusCode).toBe(400);
  }
  expect(streamSpeech).not.toHaveBeenCalled();
});

it('validates audio and enforces rate limiting before transcription', async () => {
  let response = res();
  await transcribe({ method: 'POST', body: { audio: 'not base64!' }, headers: {} }, response);
  expect(response.statusCode).toBe(400);
  // forzar límite de transcripción
  const ip = `transcribe-limit-${Date.now()}`;
  for (let i = 0; i < 15; i++) await checkLimit('transcribe', ip);
  response = res();
  await transcribe({ method: 'POST', body: { audio: 'AAAA', mimeType: 'audio/webm' }, headers: { 'x-forwarded-for': ip } }, response);
  expect(response.statusCode).toBe(429);
  expect(transcribeAudio).not.toHaveBeenCalled();
});

it('rejects requests beyond the tts rate limit', async () => {
  const ip = `tts-limit-${Date.now()}`;
  for (let i = 0; i < 120; i++) await checkLimit('tts', ip);
  const response = res();
  await tts({ method: 'GET', query: { text: 'hola', voice: 'es-AR-TomasNeural' }, headers: { 'x-forwarded-for': ip } }, response);
  expect(response.statusCode).toBe(429);
  expect(streamSpeech).not.toHaveBeenCalled();
});
