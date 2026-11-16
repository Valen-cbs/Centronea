import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { invalidateData, rememberData, resetDataCacheForTests } from '../../api/_lib/dataCache.js';

beforeEach(() => {
  resetDataCacheForTests();
});
afterEach(() => vi.useRealTimers());

it('bounds distinct concurrent cache misses while still deduplicating in-flight requests', async () => {
  const complete = [];
  const producer = vi.fn(() => new Promise(resolve => complete.push(resolve)));
  const pending = Array.from({ length: 100 }, (_, key) => rememberData('cars', { key }, producer));
  const duplicate = rememberData('cars', { key: 0 }, producer);
  await expect(rememberData('cars', { key: 'overflow' }, producer)).rejects.toMatchObject({ status: 503 });
  expect(producer).toHaveBeenCalledTimes(100);
  complete.forEach(resolve => resolve('ok'));
  await expect(Promise.all([...pending, duplicate])).resolves.toHaveLength(101);
  producer.mockResolvedValue('new');
  expect(await rememberData('cars', { key: 'overflow' }, producer)).toBeDefined();
});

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

it('does not return or store an invalidated in-flight result and joins the new generation', async () => {
  let resolveOld;
  let resolveFresh;
  const producer = vi.fn()
    .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
    .mockImplementationOnce(() => new Promise(resolve => { resolveFresh = resolve; }));
  const old = rememberData('cars', { page: 1 }, producer);
  const otherOld = rememberData('cars', { page: 1 }, producer);
  invalidateData('cars');
  const fresh = rememberData('cars', { page: 1 }, producer);
  resolveOld({ data: ['old'] });
  await Promise.resolve();
  await Promise.resolve();
  expect(producer).toHaveBeenCalledTimes(2);
  resolveFresh({ data: ['new'] });
  expect(await Promise.all([old, otherOld, fresh])).toEqual(Array(3).fill({ data: ['new'] }));
  expect(await rememberData('cars', { page: 1 }, producer)).toEqual({ data: ['new'] });
  expect(producer).toHaveBeenCalledTimes(2);
});

it('counts its bounded TTL from producer completion rather than the start of a slow read', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  let complete;
  const producer = vi.fn().mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }))
    .mockResolvedValueOnce('refreshed');
  const pending = rememberData('cars', {}, producer, { ttlSeconds: 9999 });
  vi.advanceTimersByTime(180_000);
  complete('slow-result');
  expect(await pending).toBe('slow-result');
  vi.advanceTimersByTime(119_999);
  expect(await rememberData('cars', {}, producer)).toBe('slow-result');
  vi.advanceTimersByTime(1);
  expect(await rememberData('cars', {}, producer)).toBe('refreshed');
  expect(producer).toHaveBeenCalledTimes(2);
});
