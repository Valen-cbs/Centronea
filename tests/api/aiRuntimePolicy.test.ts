import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defaultAiPolicy } from '../../shared/aiPolicy.js';

const mocks = vi.hoisted(() => ({ policy: vi.fn(), usage: vi.fn(), waitUntil: vi.fn() }));
vi.mock('../../api/_repositories/aiOperationsRepository.js', () => ({
  getPolicyRevision: mocks.policy, insertAiAttempt: mocks.usage,
}));
vi.mock('@vercel/functions', () => ({ waitUntil: mocks.waitUntil }));
import { getRuntimeAiPolicy, refreshRuntimeAiPolicy } from '../../api/_services/aiRuntimePolicy.js';
import { beginAiAttempt } from '../../api/_services/aiUsageService.js';

beforeEach(() => {
  vi.resetAllMocks();
  refreshRuntimeAiPolicy(defaultAiPolicy);
});

afterEach(() => vi.restoreAllMocks());

it('usa la política persistida, comparte la lectura y actualiza la caché al publicar', async () => {
  const current = { ...defaultAiPolicy, weeklyCatalog: !defaultAiPolicy.weeklyCatalog };
  mocks.policy.mockResolvedValueOnce({ policy: current }).mockResolvedValueOnce({ policy: defaultAiPolicy });
  const policies = await Promise.all([getRuntimeAiPolicy(), getRuntimeAiPolicy()]);
  expect(policies).toEqual([current, current]);
  expect(mocks.policy).toHaveBeenCalledOnce();
  refreshRuntimeAiPolicy(defaultAiPolicy);
  expect(await getRuntimeAiPolicy()).toEqual(defaultAiPolicy);
  expect(mocks.policy).toHaveBeenCalledTimes(2);
});

it('conserva la última configuración publicada si se agota el tiempo de lectura', async () => {
  const published = { ...defaultAiPolicy, weeklyCatalog: !defaultAiPolicy.weeklyCatalog };
  refreshRuntimeAiPolicy(published);
  const pendingQuery = Promise.withResolvers();
  mocks.policy.mockReturnValueOnce(pendingQuery.promise);
  const deadline = new AbortController();
  vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal);
  const response = getRuntimeAiPolicy();
  deadline.abort();
  expect(await response).toEqual(published);
  pendingQuery.resolve({ policy: published });
});

it('refreshes the model policy while interactive requests continue with a recent confirmed policy', async () => {
  const stored = { ...defaultAiPolicy, weeklyCatalog: true };
  const date = vi.spyOn(Date, 'now').mockReturnValue(100_000);
  refreshRuntimeAiPolicy(stored);
  const pending = Promise.withResolvers<{ policy: typeof defaultAiPolicy }>();
  mocks.policy.mockReturnValueOnce(pending.promise);
  date.mockReturnValue(121_000);

  expect(await Promise.all([getRuntimeAiPolicy({ interactive: true }), getRuntimeAiPolicy({ interactive: true })]))
    .toEqual([stored, stored]);
  expect(mocks.policy).toHaveBeenCalledOnce();
  expect(mocks.waitUntil).toHaveBeenCalledOnce();

  pending.resolve({ policy: defaultAiPolicy });
  await mocks.waitUntil.mock.calls[0][0];
  expect(await getRuntimeAiPolicy({ interactive: true })).toEqual(defaultAiPolicy);
  expect(mocks.policy).toHaveBeenCalledOnce();
});

it('registra un intento una sola vez en segundo plano con su resultado real', async () => {
  const pendingWrite = Promise.withResolvers<void>();
  mocks.usage.mockReturnValueOnce(pendingWrite.promise);
  const attempt = beginAiAttempt('chat', 'google:ejemplo', 2);
  attempt.first();
  attempt.finish('error', { statusCode: 429 });
  attempt.finish('ok');
  expect(mocks.usage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    workflow: 'chat', provider: 'google', id: 'ejemplo', attempt: 2, outcome: 'error', status: 429,
    firstMs: expect.any(Number), ms: expect.any(Number),
  }));
  expect(mocks.waitUntil).toHaveBeenCalledOnce();
  pendingWrite.resolve();
  await mocks.waitUntil.mock.calls[0][0];
});
