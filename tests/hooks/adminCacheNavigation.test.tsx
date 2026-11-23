/** @vitest-environment happy-dom */
import type { VehicleId } from '../../src/types/catalog.js';
import React, { useLayoutEffect } from 'react';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { api } from '../../src/lib/apiClient.js';
import { useAdminAutos } from '../../src/hooks/useAdminAutos.js';
import AdminHome from '../../src/components/admin/AdminHome.jsx';
import { clearCatalogQueryCache, fetchAdminAutosRows, getCachedAdminCatalog, prefetchAdminInventory } from '../../src/services/catalogService.js';
import { invalidateAdminData } from '../../src/services/adminDataCache.js';
import { notifyAdminInventoryChange } from '../../src/services/adminInventoryEvents.js';
import { useAutoDetail } from '../../src/hooks/useAutoDetail.js';
import { TestRouter } from '../helpers/TestRouter.jsx';

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); invalidateAdminData(); clearCatalogQueryCache();
  sessionStorage.setItem('centronea_admin_session', JSON.stringify({ token: 'session' }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('opens an editable complete private row without an extra request or disabled form', async () => {
  const car = { id: 'one', marca: 'Toyota', modelo: 'Corolla', fotos: ['https://photos.example/a.webp'],
    fotos_total: 1, fotos_historial: {}, propietario: 'Miguel', propietario_entidad: null, revision: '100' };
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: [car], total: 1, version: '100', exchangeRate: 1200 });
  await prefetchAdminInventory();
  const { result } = renderHook(() => useAutoDetail('one', { admin: true }), {
    wrapper: ({ children }) => <TestRouter initialEntries={['/admin/editar/one']}>{children}</TestRouter>,
  });
  expect(result.current.auto?.propietario).toBe('Miguel');
  expect(result.current.loading).toBe(false);
  await act(async () => {});
  expect(get).toHaveBeenCalledOnce();
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('Corolla');
});

it('revalidates retained private rows on focus and groups repeated focus events', async () => {
  let now = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: [{ id: 'one', marca: 'Ford', precio: 100 }], total: 1, version: '100', exchangeRate: 1200 });
  const { result, rerender } = renderHook(({ query }) => useAdminAutos({ query }), { initialProps: { query: '' } });
  await waitFor(() => expect(result.current.autos).toHaveLength(1));
  rerender({ query: 'Ford' });
  await waitFor(() => expect(result.current.autos).toHaveLength(1));
  expect(get).toHaveBeenCalledOnce();
  get.mockResolvedValue({ data: [{ id: 'two', marca: 'Ford', precio: 200 }], total: 1, version: '200', exchangeRate: 1200 });
  for (let index = 0; index < 3; index++) await act(async () => window.dispatchEvent(new Event('focus')));
  expect(result.current.autos.map(auto => auto.id)).toEqual(['two']);
  expect(get).toHaveBeenCalledTimes(2);
  now += 30_001;
  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(get).toHaveBeenCalledTimes(3);
});

it('refreshes only the matching private detail from another tab and respects the draft guard', async () => {
  let draftDirty = false;
  const shouldRevalidate = () => !draftDirty;
  const detail = { id: 'one', fotos: [], fotos_historial: {}, propietario: null };
  const get = vi.spyOn(api, 'get').mockResolvedValue({ ...detail, modelo: 'Inicial', revision: '100' });
  const { result } = renderHook(() => useAutoDetail('one', { admin: true, shouldRevalidate }), {
    wrapper: ({ children }) => <TestRouter initialEntries={['/admin/editar/one']}>{children}</TestRouter>,
  });
  await waitFor(() => expect(result.current.auto?.modelo).toBe('Inicial'));
  get.mockResolvedValue({ ...detail, modelo: 'Actualizado', revision: '200' });
  const notifyTab = async (id: string) => act(async () => {
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'centronea_admin_inventory_change', newValue: JSON.stringify({ action: 'update', id }),
    }));
  });
  await notifyTab('another');
  expect(get).toHaveBeenCalledOnce();
  await notifyTab('one');
  expect(result.current.auto?.modelo).toBe('Actualizado');
  expect(get).toHaveBeenCalledTimes(2);
  draftDirty = true;
  await notifyTab('one');
  expect(get).toHaveBeenCalledTimes(2);
  expect(result.current.auto?.revision).toBe('200');
});

it('reuses the home overview and analytics across navigation and focus but refreshes confirmed changes', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (_path, params) => (params && 'view' in params ? params.view : undefined) === 'overview'
    ? { total: 42, published: 30, sold: 10, trash: 2 }
    : { period: { start: '2026-11-01', end: '2026-11-15' }, vercel: { status: 'not_configured' } });
  const first = render(<AdminHome onViewChange={vi.fn()} onOpenRateConfig={vi.fn()} onNavigate={vi.fn()} />);
  await screen.findByText('42');
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  first.unmount();
  render(<AdminHome onViewChange={vi.fn()} onOpenRateConfig={vi.fn()} onNavigate={vi.fn()} />);
  expect(screen.getByText('42')).toBeDefined();
  for (let index = 0; index < 3; index++) await act(async () => window.dispatchEvent(new Event('focus')));
  expect(get).toHaveBeenCalledTimes(2);
  await act(async () => notifyAdminInventoryChange('delete', 'one'));
  expect(get.mock.calls.filter(([, params]) => (params && 'view' in params ? params.view : undefined) === 'overview')).toHaveLength(2);
  expect(get.mock.calls.filter(([, params]) => (params && 'view' in params ? params.view : undefined) === 'analytics')).toHaveLength(1);
});

const sections = {
  published: { trash: 'exclude', sold: 'exclude' },
  sold: { trash: 'exclude', sold: 'only' },
  trash: { trash: 'only', sold: 'exclude' },
};
type Section = keyof typeof sections;

function sectionResult(params: object = {}) {
  if ('inventory' in params && params.inventory === 'all') return {
    data: [{ id: 'published', marca: 'Ford', precio: 100 },
      { id: 'sold', marca: 'Ford', precio: 100, sold_at: '2026-11-01' },
      { id: 'trash', marca: 'Ford', precio: 100, deleted_at: '2026-11-02' }],
    total: 3, version: '100', exchangeRate: 1200,
  };
  const id = 'trash' in params && params.trash === 'only' ? 'trash' : 'sold' in params && params.sold === 'only' ? 'sold' : 'published';
  return { data: [{ id, marca: 'Ford', precio: 100 }], total: 1, version: '100', exchangeRate: 1200 };
}

it('prepares each private section once and commits cached tab switches without loading or old rows', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (_path, params) => sectionResult(params));
  await fetchAdminAutosRows(sections.published);
  await Promise.all([prefetchAdminInventory(), prefetchAdminInventory()]);
  expect(get).toHaveBeenCalledOnce();
  const commits: { section: Section; loading: boolean; ids: VehicleId[] }[] = [];
  const { result, rerender } = renderHook(({ section }: { section: Section }) => {
    const query = useAdminAutos({ ...sections[section], pageSize: 12 });
    useLayoutEffect(() => { commits.push({ section, loading: query.loading, ids: query.autos.map(auto => auto.id) }); });
    return query;
  }, { initialProps: { section: 'published' } });
  for (const section of ['sold', 'trash', 'published', 'trash', 'sold'] as const) {
    rerender({ section });
    expect(result.current.loading).toBe(false);
    expect(result.current.autos.map(auto => auto.id)).toEqual([section]);
    expect(result.current.pagination.total).toBe(1);
  }
  await act(async () => {});
  expect(commits.every(commit => !commit.loading && commit.ids.join() === commit.section)).toBe(true);
  expect(get).toHaveBeenCalledOnce();
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('Ford');
});

it('shares one cold request when switching sections before the first response and shows only the final section', async () => {
  const { promise, resolve: resolveSnapshot } = Promise.withResolvers<ReturnType<typeof sectionResult>>();
  const get = vi.spyOn(api, 'get').mockReturnValue(promise);
  const { result, rerender } = renderHook(({ section }: { section: Section }) => useAdminAutos(sections[section]), {
    initialProps: { section: 'published' },
  });
  rerender({ section: 'sold' });
  expect(result.current.loading).toBe(true);
  expect(result.current.autos).toEqual([]);
  expect(result.current.pagination.total).toBe(0);
  rerender({ section: 'published' });
  expect(result.current.loading).toBe(true);
  await vi.waitFor(() => expect(get).toHaveBeenCalledOnce());
  await act(async () => resolveSnapshot(sectionResult({ inventory: 'all' })));
  expect(result.current.autos[0].id).toBe('published');
  expect(result.current.loading).toBe(false);
  expect(get).toHaveBeenCalledOnce();
});

it('expires and invalidates prepared sections, never reusing another session or a failed preparation', async () => {
  let now = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const get = vi.spyOn(api, 'get').mockImplementation(async (_path, params) => sectionResult(params));
  await prefetchAdminInventory();
  expect(getCachedAdminCatalog(sections.sold)?.data[0].id).toBe('sold');
  now += 300_001;
  expect(getCachedAdminCatalog(sections.sold)).toBeNull();
  await prefetchAdminInventory();
  expect(get).toHaveBeenCalledTimes(2);
  clearCatalogQueryCache();
  expect(getCachedAdminCatalog(sections.published)).toBeNull();
  get.mockRejectedValueOnce(new Error('offline'));
  await prefetchAdminInventory();
  expect(getCachedAdminCatalog(sections.published)).toBeNull();
  await fetchAdminAutosRows(sections.published);
  expect(getCachedAdminCatalog(sections.published)).not.toBeNull();
  sessionStorage.setItem('centronea_admin_session', JSON.stringify({ token: 'other' }));
  expect(getCachedAdminCatalog(sections.published)).toBeNull();
  sessionStorage.clear();
  const calls = get.mock.calls.length;
  await prefetchAdminInventory();
  expect(get).toHaveBeenCalledTimes(calls);
});

it('discards prepared archive data after a confirmed sale and shows the new destination', async () => {
  const car = { id: 'one', marca: 'Ford', precio: 100 };
  let sold = false;
  const get = vi.spyOn(api, 'get').mockImplementation(async () => ({
    data: [{ ...car, sold_at: sold ? '2026-11-18' : null }], total: 1,
    version: sold ? '200' : '100', exchangeRate: 1200,
  }));
  vi.spyOn(api, 'post').mockImplementation(async () => {
    sold = true;
    return { ok: true, id: car.id, sold_at: '2026-11-18', version: '200' };
  });
  await prefetchAdminInventory();
  const { result, rerender } = renderHook(({ section }: { section: Section }) => useAdminAutos(sections[section]), {
    initialProps: { section: 'published' },
  });
  expect(result.current.autos).toHaveLength(1);
  await act(async () => { await result.current.markSold(car); });
  await waitFor(() => expect(result.current.autos).toHaveLength(0));
  expect(getCachedAdminCatalog(sections.sold)?.data[0].id).toBe('one');
  rerender({ section: 'sold' });
  await waitFor(() => expect(result.current.autos.map(auto => auto.id)).toEqual(['one']));
  rerender({ section: 'published' });
  expect(result.current.autos).toEqual([]);
  expect(result.current.loading).toBe(false);
  expect(get).toHaveBeenCalledTimes(2);
});
