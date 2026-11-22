import { beforeEach, expect, it, vi } from 'vitest';
const { sql } = vi.hoisted(() => ({ sql: vi.fn() }));
vi.mock('../../api/_lib/db.js', () => ({ getSql: () => sql }));
beforeEach(() => { vi.resetModules(); sql.mockReset(); });

it('reads the complete Neon configuration after a cold write', async () => {
  sql.mockResolvedValueOnce([]).mockResolvedValueOnce([
    { clave: 'usd_to_ars_rate', valor: '1500' },
    { clave: 'centronea_carousel_config', valor: '{}' },
  ]);
  const repository = await import('../../api/_repositories/configRepository.js');
  await repository.updateConfig('usd_to_ars_rate', '1500');
  expect(await repository.getAllConfig()).toEqual({ usd_to_ars_rate: '1500', centronea_carousel_config: '{}' });
  expect(sql).toHaveBeenCalledTimes(2);
});

it('does not cache a read that started before a successful write', async () => {
  let resolveRead!: (rows: { clave: string; valor: string }[]) => void;
  sql.mockImplementationOnce(() => new Promise(resolve => { resolveRead = resolve; }))
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ clave: 'rate', valor: 'new' }]);
  const repository = await import('../../api/_repositories/configRepository.js');
  const oldRead = repository.getAllConfig();
  await Reflect.apply(repository.updateConfig, undefined, ['rate', 'new']);
  resolveRead([{ clave: 'rate', valor: 'old' }]);
  await oldRead;
  expect(await repository.getAllConfig()).toEqual({ rate: 'new' });
});

it('shares concurrent reads and retries after a failed read', async () => {
  sql.mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce([{ clave: 'rate', valor: '1500' }]);
  const repository = await import('../../api/_repositories/configRepository.js');
  const results = await Promise.allSettled([repository.getAllConfig(), repository.getAllConfig()]);
  expect(results.every(result => result.status === 'rejected')).toBe(true);
  expect(sql).toHaveBeenCalledTimes(1);
  expect(await repository.getAllConfig()).toEqual({ rate: '1500' });
});

it('reads a committed revision without joining a configuration read started before the write', async () => {
  let resolveRead!: (rows: { clave: string; valor: string }[]) => void;
  sql.mockImplementationOnce(() => new Promise(resolve => { resolveRead = resolve; }))
    .mockResolvedValueOnce([{ version: '31' }]);
  const repository = await import('../../api/_repositories/configRepository.js');
  const oldConfig = repository.getAllConfig();
  expect(await repository.getCatalogRevision()).toBe('31');
  resolveRead([{ clave: 'catalog_version', valor: '30' }]);
  expect(await oldConfig).toEqual({ catalog_version: '30' });
  expect(sql).toHaveBeenCalledTimes(2);
});
