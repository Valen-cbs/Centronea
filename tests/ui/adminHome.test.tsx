/** @vitest-environment happy-dom */
import { assertTestValue, requireTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
const mocks = vi.hoisted(() => ({ get: vi.fn(), rate: 1420 as number | null }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: { get: mocks.get } }));
vi.mock('../../src/contexts/ConfigContext.jsx', () => ({ useConfig: () => ({ usdToArsRate: mocks.rate }) }));
import AdminActivityContent from '../../src/components/admin/AdminActivityContent.jsx';
import type { InventoryOverview } from '../../src/services/adminDataService.js';
import AdminHome from '../../src/components/admin/AdminHome.jsx';
import { notifyAdminInventoryChange } from '../../src/services/adminInventoryEvents.js';

beforeEach(() => {
  localStorage.removeItem('centronea_admin_analytics_order_v1');
  vi.stubEnv('VITE_VERCEL_ANALYTICS_URL', '');
  mocks.rate = 1420;
  mocks.get.mockImplementation(async (_path, params) => params.view === 'overview'
    ? { total: 46, published: 31, sold: 12, trash: 3 }
    : params.view === 'analytics-day'
      ? { status: 'connected', day: params.date, routes: [], countries: [] }
      : { period: { start: '2026-09-15', end: '2026-10-14' }, google: { status: 'not_configured' }, vercel: { status: 'not_configured' } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllEnvs(); });

describe('admin home', () => {
  it('updates counts after vehicle changes without reloading analytics or accepting an older count response', async () => {
    render(<AdminHome onViewChange={vi.fn()} onOpenRateConfig={vi.fn()} onNavigate={vi.fn()} />);
    await screen.findByText('46');
    const { promise, resolve: resolveOlder } = Promise.withResolvers<InventoryOverview>();
    mocks.get.mockReturnValueOnce(promise)
      .mockResolvedValueOnce({ total: 45, published: 30, sold: 12, trash: 3 });
    act(() => { notifyAdminInventoryChange('update', 'one'); });
    act(() => { notifyAdminInventoryChange('permanent-delete', 'two'); });
    await screen.findByText('45');
    await act(async () => { resolveOlder({ total: 46, published: 31, sold: 12, trash: 3 }); });
    expect(screen.queryByText('46')).toBeNull();
    expect(mocks.get.mock.calls.filter(([, params]) => params.view === 'analytics')).toHaveLength(1);
    await act(async () => { window.dispatchEvent(new Event('focus')); });
    await waitFor(() => expect(mocks.get.mock.calls.filter(([, params]) => params.view === 'overview')).toHaveLength(4));
  });
  it('shows full inventory counts and opens the original published, sold and trash sections', async () => {
    const onViewChange = vi.fn();
    const onOpenRateConfig = vi.fn();
    render(<AdminHome onViewChange={onViewChange} onOpenRateConfig={onOpenRateConfig} onNavigate={vi.fn()} />);
    await screen.findByText('46');
    for (const [label, count, view] of [['Autos publicados', '31', 'catalog'], ['Autos vendidos', '12', 'sold'], ['En papelera', '3', 'trash']]) {
      const button = screen.getByRole('button', { name: new RegExp(label) });
      expect(within(button).getByText(count)).toBeDefined();
      fireEvent.click(button);
      expect(onViewChange).toHaveBeenLastCalledWith(view);
    }
    expect(screen.getByText('$ 1.420')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar cotización' }));
    expect(onOpenRateConfig).toHaveBeenCalledOnce();
    expect(mocks.get).toHaveBeenCalledWith('/api/config', { scope: 'admin', view: 'overview' });
  });

  it('keeps missing analytics as dashes and supports keyboard navigation between sources', async () => {
    render(<AdminActivityContent />);
    await screen.findByText('Por conectar');
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getAllByText('—')).toHaveLength(2);
    expect(screen.queryByRole('img')).toBeNull();
    const vercel = screen.getByRole('tab', { name: 'Vercel Analytics' });
    const google = screen.getByRole('tab', { name: 'Google Analytics' });
    expect(screen.getAllByRole('tab')[0]).toBe(vercel);
    expect(vercel.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole<HTMLAnchorElement>('link', { name: 'Abrir Vercel' }).href).toBe('https://vercel.com/dashboard');
    fireEvent.keyDown(vercel, { key: 'ArrowRight' });
    expect(google.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(google);
  });

  it('renders real traffic data and a daily chart without combining provider visitors', async () => {
    mocks.get.mockImplementation(async (_path, params) => params.view === 'overview'
      ? { total: 0, published: 0, sold: 0, trash: 0 }
      : { period: { start: '2026-09-15', end: '2026-10-14' }, google: { status: 'connected', visitors: 125, pageviews: 360, daily: [{ date: '2026-10-01', pageviews: 360 }] } });
    render(<AdminActivityContent />);
    fireEvent.click(screen.getByRole('tab', { name: 'Google Analytics' }));
    await screen.findByText('125');
    expect(screen.getByText('360')).toBeDefined();
    expect(screen.getByRole('group', { name: 'Páginas vistas, agrupado por día' })).toBeDefined();
    expect(screen.queryByText('Conectado')).toBeNull();
    const totals = document.querySelector<HTMLElement>('.admin-home-traffic-totals');
    assertTestValue(totals, "totals");
    expect(totals.children[0].classList.contains('admin-home-status')).toBe(false);
    expect(totals.querySelector<HTMLElement>(':scope > :first-child')?.style.textAlign).toBe('');
    expect(screen.queryByText('Vehículos cargados')).toBeNull();
  });

  it('lets the admin select a day and see Vercel routes and countries', async () => {
    mocks.get.mockImplementation(async (_path, params) => {
      if (params.view === 'overview') return { total: 46, published: 31, sold: 12, trash: 3 };
      if (params.view === 'analytics-day') return { status: 'connected', day: params.date,
        routes: [{ name: '/', visitors: 8, pageviews: 14 }, { name: '/auto/12345678-1234-1234-1234-123456789abc', vehicleLabel: 'Chevrolet Classic · 2012', visitors: 3, pageviews: 4 }, { name: '/auto/removed', visitors: 1, pageviews: 2 }],
        countries: [{ name: 'AR', visitors: 7, pageviews: 12 }] };
      return { period: { start: '2026-09-15', end: '2026-10-14' }, google: { status: 'not_configured' }, vercel: {
        status: 'connected', visitors: 678, pageviews: 2153,
        daily: [{ date: '2026-10-13', visitors: 21, pageviews: 43 }, { date: '2026-10-14', visitors: 28, pageviews: 71 }],
      } };
    });
    render(<AdminActivityContent />);
    await screen.findByText('28', { selector: '.admin-home-traffic-totals strong' });
    expect(requireTestValue(document.querySelector<HTMLElement>('.admin-home-traffic-totals'), "document.querySelector<HTMLElement>('.admin-home-traffic-totals')").textContent).toContain('71');
    const chartScroll = screen.getByRole('group', { name: 'Visitantes por día, agrupado por día' });
    expect(chartScroll.className).toContain('admin-home-chart-scroll');
    expect(requireTestValue(chartScroll.querySelector<HTMLElement>('.admin-home-chart-canvas'), 'chart canvas').style.getPropertyValue('--admin-chart-min-width')).toBe('1440px');
    await screen.findByText('Argentina');
    expect(screen.queryByText('Últimos 30 días completos · cada fuente se consulta por separado')).toBeNull();
    expect(screen.queryByText('Arrastrá las fuentes para cambiar el orden.')).toBeNull();
    expect(screen.getByText('Detalle del 14 de octubre de 2026')).toBeDefined();
    expect(screen.getByText('2 vehículos')).toBeDefined();
    expect(screen.getByText('Páginas visitadas')).toBeDefined();
    expect(screen.getByText('Países')).toBeDefined();
    expect(screen.queryByText('Clics')).toBeNull();
    expect(screen.queryByText('Secciones visitadas')).toBeNull();
    expect(screen.getByText('Chevrolet Classic · 2012')).toBeDefined();
    expect(screen.getByText('3 visitantes · 4 vistas')).toBeDefined();
    expect(screen.getByText('Vehículo no disponible')).toBeDefined();
    expect(screen.queryByText(/12345678-1234/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /2026-10-13/ }));
    await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('/api/config', { scope: 'admin', view: 'analytics-day', date: '2026-10-13' }));
  });

  it('groups daily visits by week or month and draws a line chart', async () => {
    mocks.get.mockImplementation(async (_path, params) => params.view === 'overview'
      ? { total: 0, published: 0, sold: 0, trash: 0 }
      : { period: { start: '2026-09-15', end: '2026-10-14' }, google: { status: 'connected', visitors: 25, pageviews: 60, daily: [
        { date: '2026-09-15', pageviews: 2 }, { date: '2026-09-16', pageviews: 3 }, { date: '2026-10-01', pageviews: 5 },
      ] } });
    render(<AdminActivityContent />);
    fireEvent.click(screen.getByRole('tab', { name: 'Google Analytics' }));
    await screen.findByText('25');
    expect(document.querySelector('.admin-home-chart-line')).toBeDefined();
    fireEvent.click(within(screen.getByRole('group', { name: 'Agrupar actividad' })).getByRole('button', { name: 'Semana' }));
    expect(screen.getByRole('group', { name: 'Páginas vistas, agrupado por semana' })).toBeDefined();
    expect(screen.getByRole('button', { name: /2026-09-15 al 2026-09-20/ })).toBeDefined();
    fireEvent.click(within(screen.getByRole('group', { name: 'Agrupar actividad' })).getByRole('button', { name: 'Mes' }));
    expect(screen.getByRole('group', { name: 'Páginas vistas, agrupado por mes' })).toBeDefined();
  });

  it('does not turn failed inventory or an unconfigured exchange rate into zeroes', async () => {
    mocks.rate = null;
    mocks.get.mockRejectedValue(new Error('Offline'));
    render(<AdminHome onViewChange={vi.fn()} onOpenRateConfig={vi.fn()} onNavigate={vi.fn()} />);
    await screen.findByRole('alert');
    expect(screen.getByText('Sin configurar')).toBeDefined();
    expect(requireTestValue(screen.getByText('Vehículos cargados').closest('.admin-home-metric'), "screen.getByText('Vehículos cargados').closest('.admin-home-metric')").textContent).toContain('—');
    expect(screen.queryByRole('button', { name: 'Actualizar resumen' })).toBeNull();
  });
});

it('keeps Vercel totals, metric summaries and selected buckets in sync without extra report requests', async () => {
  mocks.get.mockImplementation(async (_path, params) => params.view === 'overview' ? { total: 0 } : params.view === 'analytics-day' ? { status: 'connected', routes: [], countries: [] } : {
    period: { start: '2026-10-01', end: '2026-10-14' },
    vercel: { status: 'connected', visitors: 40, pageviews: 90, daily: [
      { date: '2026-10-07', visitors: 5, pageviews: 10 },
      { date: '2026-10-13', visitors: 10, pageviews: 20 },
      { date: '2026-10-14', visitors: 20, pageviews: 60 },
    ] },
  });
  render(<AdminActivityContent />);
  await screen.findByRole('button', { name: /2026-10-14:/ });
  const totals = document.querySelector<HTMLElement>('.admin-home-traffic-totals');
  assertTestValue(totals, "totals");
  expect(within(requireTestValue(totals, 'traffic totals')).getByText('20')).toBeDefined();
  expect(within(requireTestValue(totals, 'traffic totals')).getByText('60')).toBeDefined();
  expect(screen.getByText('+100%')).toBeDefined();
  expect(screen.getByText('+100%').querySelector('small')).toBeNull();
  fireEvent.click(within(screen.getByRole('group', { name: 'Métrica del gráfico' })).getByRole('button', { name: 'Páginas vistas' }));
  expect(screen.getByText('+200%')).toBeDefined();
  fireEvent.click(within(screen.getByRole('group', { name: 'Agrupar actividad' })).getByRole('button', { name: 'Semana' }));
  await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('/api/config', { scope: 'admin', view: 'analytics-day', date: '2026-10-12', end: '2026-10-14' }));
  expect(screen.getByText('Detalle por semana')).toBeDefined();
  expect(within(requireTestValue(totals, 'traffic totals')).getByText('30')).toBeDefined();
  expect(within(requireTestValue(totals, 'traffic totals')).getByText('80')).toBeDefined();
  expect(within(requireTestValue(totals, 'traffic totals')).getByText('Visitantes · suma diaria')).toBeDefined();
  // La semana seleccionada está incompleta: no compara contra siete días completos.
  expect(screen.queryByText('+500%')).toBeNull();
  fireEvent.click(within(screen.getByRole('group', { name: 'Agrupar actividad' })).getByRole('button', { name: 'Mes' }));
  await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('/api/config', { scope: 'admin', view: 'analytics-day', date: '2026-10-01', end: '2026-10-14' }));
  expect(screen.getByText('Detalle por mes')).toBeDefined();
  expect(within(requireTestValue(totals, 'traffic totals')).getByText('35')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Todo el período' }));
  expect(within(requireTestValue(totals, 'traffic totals')).getByText('40')).toBeDefined();
  expect(within(requireTestValue(totals, 'traffic totals')).getByText('Visitantes únicos')).toBeDefined();
  expect(mocks.get.mock.calls.filter(([, params]) => params.view === 'analytics')).toHaveLength(1);
});

it('previews only the last seven days of real traffic and opens activity directly', async () => {
  const onNavigate = vi.fn();
  mocks.get.mockImplementation(async (_path, params) => params.view === 'overview' ? { total: 1 } : {
    period: { start: '2026-10-01', end: '2026-10-14' },
    vercel: { status: 'connected', pageviews: 999, daily: [
      { date: '2026-10-07', pageviews: 500 },
      { date: '2026-10-08', pageviews: 10 },
      { date: '2026-10-14', pageviews: 20 },
    ] },
    google: { status: 'connected', daily: [{ date: '2026-10-14', pageviews: 200 }] },
  });
  render(<AdminHome onViewChange={vi.fn()} onOpenRateConfig={vi.fn()} onNavigate={onNavigate} />);
  const preview = screen.getByRole('button', { name: 'Ver actividad del sitio' });
  await within(preview).findByText('30');
  expect(within(preview).getByText('Últimos 7 días')).toBeDefined();
  fireEvent.click(preview);
  expect(onNavigate).toHaveBeenCalledWith('/admin/actividad');
});
