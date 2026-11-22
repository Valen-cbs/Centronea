import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { checkSharedLimit } from '../../api/_lib/sharedRateLimit.js';

beforeEach(() => {
  vi.stubEnv('ADMIN_JWT_SECRET', 'test-secret-for-rate-limits');
  for (const key of ['RATE_LIMIT_REDIS_REST_URL', 'RATE_LIMIT_REDIS_REST_TOKEN', 'LOGIN_REDIS_REST_URL', 'LOGIN_REDIS_REST_TOKEN']) vi.stubEnv(key, '');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function redis(result: unknown) {
  vi.stubEnv('LOGIN_REDIS_REST_URL', 'https://redis.example');
  vi.stubEnv('LOGIN_REDIS_REST_TOKEN', 'token');
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ result }) });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

it('keeps the local fallback when no shared storage is configured', async () => {
  await expect(checkSharedLimit('chat', 'ip', 10, 60000)).resolves.toBeNull();
});

it('reuses configured login storage with atomic TTL and HMAC instead of raw IP', async () => {
  const fetchMock = redis([1, 9, 60000]);
  expect(await checkSharedLimit('chat', '203.0.113.42', 10, 60000)).toEqual({ success: true, limit: 10, remaining: 9, reset: 60 });
  const [, options] = fetchMock.mock.calls[0];
  const body = JSON.parse(options.body);
  expect(body.slice(2)).toEqual([1, expect.stringMatching(/^centronea:limit:v1:chat:[a-f0-9]{64}$/), 10, 60000]);
  expect(options.body).not.toContain('203.0.113.42');
  expect(options.redirect).toBe('error');
});

it('honors a shared block from another serverless instance', async () => {
  redis([0, 0, 12001]);
  expect(await checkSharedLimit('tts', 'ip', 120, 60000)).toMatchObject({ success: false, remaining: 0, reset: 13 });
});

it.each([null, [1, 9, -1], [1, 999, 60000], ['1', 9, 60000], [1, 9]])('rejects malformed shared responses instead of falling back: %j', async result => {
  redis(result);
  await expect(checkSharedLimit('chat', 'ip', 10, 60000)).rejects.toMatchObject({ status: 503 });
});

it('fails closed on outages and incomplete explicit configuration', async () => {
  const fetchMock = redis([1, 9, 60000]);
  fetchMock.mockRejectedValueOnce(new Error('secret service details'));
  await expect(checkSharedLimit('chat', 'ip', 10, 60000)).rejects.toMatchObject({ status: 503 });
  vi.stubEnv('RATE_LIMIT_REDIS_REST_TOKEN', 'partial');
  await expect(checkSharedLimit('chat', 'ip', 10, 60000)).rejects.toMatchObject({ status: 503 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
