import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const { limit, streamSpeech, transcribeAudio } = vi.hoisted(() => ({ limit: vi.fn(), streamSpeech: vi.fn(), transcribeAudio: vi.fn() }));
vi.mock('@upstash/ratelimit', () => ({ Ratelimit: class {
  static slidingWindow() { return {}; }
  limit = limit;
} }));
vi.mock('@upstash/redis', () => ({ Redis: class {} }));
vi.mock('../../api/_services/speechService.js', () => ({ synthesizeSpeech: streamSpeech }));
vi.mock('../../api/_services/transcriptionService.js', () => ({ transcribeAudio }));
import { enforceRateLimit, checkLimit, requiresSharedRateLimit } from '../../api/_lib/rateLimiter.js';
import tts from '../../api/tts.js';
import transcribe from '../../api/transcribe.js';
import { chatRequestSchema } from '../../api/_schemas/chatSchemas.js';
const res = () => ({ headers: {}, statusCode: 200, setHeader(k,v) {this.headers[k]=v;}, status(s) {this.statusCode=s;return this;}, json(body) {this.body=body;} });
beforeEach(() => { vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example'); vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test'); limit.mockReset(); streamSpeech.mockClear(); transcribeAudio.mockClear(); });
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });
it('converts the Redis absolute reset timestamp to Retry-After seconds', async () => {
  vi.useFakeTimers(); vi.setSystemTime(1700000000000);
  limit.mockResolvedValue({ success: false, reset: Date.now() + 45000 });
  const response = res();
  await expect(enforceRateLimit({ headers: {} }, response, 'login')).rejects.toMatchObject({ status: 429 });
  expect(response.headers['Retry-After']).toBe('45');
});
it('does not bypass a configured Redis outage through a fresh memory counter', async () => {
  limit.mockRejectedValue(new Error('network'));
  await expect(checkLimit('chat', 'ip')).rejects.toMatchObject({ status: 503 });
});
it('requires shared Redis when RATE_LIMIT_REQUIRE_REDIS is set', () => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
  vi.stubEnv('RATE_LIMIT_REQUIRE_REDIS', 'true');
  expect(requiresSharedRateLimit()).toBe(true);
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
  limit.mockResolvedValue({ success: false, reset: Date.now() + 1000 });
  response = res();
  await transcribe({ method: 'POST', body: { audio: 'AAAA', mimeType: 'audio/webm' }, headers: {} }, response);
  expect(response.statusCode).toBe(429);
  expect(transcribeAudio).not.toHaveBeenCalled();
});
