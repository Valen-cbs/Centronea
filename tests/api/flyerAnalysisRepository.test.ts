import { beforeEach, expect, it, vi } from 'vitest';
const { sql } = vi.hoisted(() => ({ sql: vi.fn() }));
vi.mock('../../api/_lib/db.js', () => ({ getSql: () => sql }));
import { claimFlyerJobs, completeFlyerAnalysis, failFlyerJob } from '../../api/_repositories/flyerAnalysisRepository.js';

beforeEach(() => sql.mockReset().mockResolvedValue([]));

it('reserves recoverable jobs atomically without sharing a locked job between workers', async () => {
  const job = { id: 1, auto_id: 'car', attempts: 2, fotos: ['photo'] };
  sql.mockResolvedValueOnce([job]);
  await expect(claimFlyerJobs(1)).resolves.toEqual([job]);
  const [parts, ...values] = sql.mock.calls[0];
  const query = parts.join('?');
  expect(query).toContain('FOR UPDATE OF j SKIP LOCKED');
  expect(query).toContain("j.status = 'failed'");
  expect(query).toContain("j.status = 'processing'");
  expect(query).toContain('j.attempts < 3');
  expect(query).toContain("interval '10 minutes'");
  expect(query).toContain('attempts = j.attempts + 1');
  expect(values.at(-1)).toBe(1);
});

it('conditions the write on the original photos and on ownership of the claimed attempt', async () => {
  const photos = ['https://photos.example/original.jpg'];
  const job = { id: 7, attempts: 2 };
  sql.mockResolvedValueOnce([{ applied: true, completed: true }]);
  await expect(completeFlyerAnalysis('car', photos, 'Financiación vigente', job)).resolves.toBe(true);
  const [parts, ...values] = sql.mock.calls[0];
  const query = parts.join('?');
  expect(query).toContain('COALESCE(fotos, ARRAY[]::text[]) @> ?::text[]');
  expect(query).toContain('EXISTS (SELECT 1 FROM locked_job)');
  expect(query).toContain('WHERE id IN (SELECT id FROM locked_job)');
  expect(values).toContain(photos);
  expect(values).toContain(job.id);
  expect(values).toContain(job.attempts);
  expect(values).toContain('Financiación vigente');
});

it('reports a discarded result when the car or attempt changed, instead of claiming a write', async () => {
  sql.mockResolvedValueOnce([{ applied: false, completed: true }]);
  await expect(completeFlyerAnalysis('car', ['old-photo'], 'Viejo', { id: 7, attempts: 1 })).resolves.toBe(false);
});

it('records retry state only for the attempt that failed', async () => {
  await failFlyerJob({ id: 7, attempts: 2 }, 'Provider unavailable');
  const [parts, ...values] = sql.mock.calls[0];
  expect(parts.join('?')).toContain("WHERE id = ? AND attempts = ? AND status = 'processing'");
  expect(values).toEqual(['failed', 0, 'Provider unavailable', 7, 2]);
});
