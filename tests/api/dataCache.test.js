import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { invalidateData, rememberData, resetDataCacheForTests } from '../../api/_lib/dataCache.js';

beforeEach(() => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
  resetDataCacheForTests();
});
afterEach(() => vi.unstubAllEnvs());

it('shares simultaneous work and returns isolated values', async () => {
  let resolve;
  const producer = vi.fn(() => new Promise(done => { resolve = done; }));
  const first = rememberData('cars', { page: 1 }, producer);
  const second = rememberData('cars', { page: 1 }, producer);
  await vi.waitFor(() => expect(producer).toHaveBeenCalledOnce());
  resolve({ data: [{ id: 1 }] });
  const [a, b] = await Promise.all([first, second]);
  a.data[0].id = 99;
  expect(b.data[0].id).toBe(1);
  expect(await rememberData('cars', { page: 1 }, producer)).toEqual({ data: [{ id: 1 }] });
});

it('invalidates every key variant in a namespace', async () => {
  const producer = vi.fn().mockResolvedValueOnce('old').mockResolvedValueOnce('new');
  expect(await rememberData('cars', { page: 1 }, producer)).toBe('old');
  await invalidateData('cars');
  expect(await rememberData('cars', { page: 1 }, producer)).toBe('new');
  expect(producer).toHaveBeenCalledTimes(2);
});
