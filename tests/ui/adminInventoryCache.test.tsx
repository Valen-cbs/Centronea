/** @vitest-environment happy-dom */
import { assertTestValue } from '../helpers/requireTestValue.js';
import React, { Profiler } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { TestRouter } from '../helpers/TestRouter.jsx';
import { api } from '../../src/lib/apiClient.js';
import { clearCatalogQueryCache } from '../../src/services/catalogService.js';
import { invalidateAdminData } from '../../src/services/adminDataCache.js';

vi.mock('../../src/hooks/useAdminAuth.js', () => ({ useAdminAuth: () => ({ logout: vi.fn() }) }));
vi.mock('../../src/contexts/ToastContext.jsx', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../../src/components/admin/AutoForm.jsx', () => ({ default: () => <div /> }));
vi.mock('../../src/components/LoadingGrid.jsx', () => ({ default: () => <div data-testid="inventory-loading" /> }));
import AdminPanel from '../../src/pages/AdminPanel.jsx';

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); clearCatalogQueryCache(); invalidateAdminData();
  sessionStorage.setItem('centronea_admin_session', JSON.stringify({ token: 'private-session' }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function readParam(params: object | undefined, key: string): unknown {
  return params && Object.hasOwn(params, key) ? Reflect.get(params, key) : undefined;
}

function mockReads() {
  return vi.spyOn(api, 'get').mockImplementation(async (_path, params) => {
    if (readParam(params, "view") === 'overview') return { total: 3, published: 1, sold: 1, trash: 1 };
    if (readParam(params, "view") === 'analytics') return { period: { start: '2026-11-01', end: '2026-11-16' } };
    if (readParam(params, "inventory") === 'all') return {
      data: ['Publicado', 'Vendido', 'Eliminado'].map(model => ({ id: model, marca: 'Ford', modelo: model, precio: 20000,
        sold_at: model === 'Vendido' ? '2026-11-15' : null,
        deleted_at: model === 'Eliminado' ? '2026-11-15' : null })),
      total: 3, version: '100', exchangeRate: 1200,
    };
    const model = readParam(params, "trash") === 'only' ? 'Eliminado' : readParam(params, "sold") === 'only' ? 'Vendido' : 'Publicado';
    return { data: [{ id: model, marca: 'Ford', modelo: model, precio: 20000,
      sold_at: model === 'Vendido' ? '2026-11-15' : null,
      deleted_at: model === 'Eliminado' ? '2026-11-15' : null }],
    total: 1, version: '100', exchangeRate: 1200 };
  });
}

function renderPanel(path: string, onRender: React.ProfilerOnRenderCallback = () => {}) {
  return render(<TestRouter initialEntries={[path]}><Routes>
    <Route path="/admin" element={<Profiler id="inventory" onRender={onRender}><AdminPanel /></Profiler>} />
    <Route path="/admin/vehiculos" element={<Profiler id="inventory" onRender={onRender}><AdminPanel /></Profiler>} />
  </Routes></TestRouter>);
}

it('loads all sections once and switches the real panel without loading commits or GETs', async () => {
  const get = mockReads();
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const commits: boolean[] = [];
  const { container } = renderPanel('/admin/vehiculos', () => {
    commits.push(Boolean(document.querySelector('[data-testid="inventory-loading"]')));
  });
  await waitFor(() => expect(get).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.queryByTestId('inventory-loading')).toBeNull());
  commits.length = 0;
  for (const [tab, model] of [['Vendidos', 'Vendido'], ['Papelera', 'Eliminado'], ['Publicados', 'Publicado']]) {
    fireEvent.click(screen.getByRole('button', { name: tab }));
    const list = container.querySelector('.admin-inventory-section');
    assertTestValue(list, "list");
    expect(list.textContent).toContain(`Ford ${model}`);
    expect(screen.getByRole('button', { name: tab }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByTestId('inventory-loading')).toBeNull();
  }
  await act(async () => {});
  expect(commits.length).toBeGreaterThan(0);
  expect(commits.every(loading => !loading)).toBe(true);
  expect(get).toHaveBeenCalledOnce();
  expect(scroll).not.toHaveBeenCalled();
});

it('prepares one private snapshot from home so the first sold visit is already available', async () => {
  const get = mockReads();
  renderPanel('/admin');
  await screen.findByText('3');
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
  expect(get.mock.calls.filter(([, params]) => readParam(params, "photos") === 'all')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Ir a autos' }));
  fireEvent.click(screen.getByRole('button', { name: 'Vendidos' }));
  expect(screen.queryByTestId('inventory-loading')).toBeNull();
  expect(screen.getAllByText('Ford Vendido').length).toBeGreaterThan(0);
  await act(async () => {});
  expect(get.mock.calls.filter(([, params]) => readParam(params, "photos") === 'all')).toHaveLength(1);
});
