import { assertTestValue, requireTestValue } from '../helpers/requireTestValue.js';
import { TestRouter as MemoryRouter } from '../helpers/TestRouter.jsx';
/** @vitest-environment happy-dom */
import React from 'react';
import type { ComponentProps } from 'react';
import type AutoForm from '../../src/components/admin/AutoForm.jsx';
import type { useAdminAutos } from '../../src/hooks/useAdminAutos.js';
import { createCarFormValues } from '../../src/lib/carFormState.js';
import { normalizeAutoRow } from '../../src/lib/carNormalizer.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  query: vi.fn(), markSold: vi.fn(), unmarkSold: vi.fn(), permanentlyDelete: vi.fn(),
  deleteAuto: vi.fn(), restoreAuto: vi.fn(), createAuto: vi.fn(), toast: vi.fn(),
}));
vi.mock('../../src/hooks/useAdminAuth.js', () => ({ useAdminAuth: () => ({ session: { username: 'Administrador' }, logout: vi.fn() }) }));
vi.mock('../../src/hooks/useAdminAutos.js', () => ({ useAdminAutos: (filters: Parameters<typeof useAdminAutos>[0]) => mocks.query(filters) }));
vi.mock('../../src/contexts/ToastContext.jsx', () => ({ useToast: () => ({ showToast: mocks.toast }) }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: { get: vi.fn(async (_path, params) => params.view === 'overview'
  ? { total: 46, published: 31, sold: 12, trash: 3 }
  : { google: { status: 'not_configured' }, vercel: { status: 'not_configured' } }) } }));
vi.mock('../../src/components/admin/AutoForm.jsx', () => ({ default: ({ onSubmit, onDirtyChange }: ComponentProps<typeof AutoForm>) => <div>Formulario de vehículo<input aria-label="Marca del borrador" onChange={() => onDirtyChange?.(true)} /><button type="button" onClick={() => onSubmit({ values: createCarFormValues(null), newFiles: [], existingPhotos: [], removedPhotos: [] })}>Publicar vehículo</button></div> }));
import AdminPanel from '../../src/pages/AdminPanel.jsx';
import AdminTable from '../../src/components/admin/AdminTable.jsx';
import AdminHeader from '../../src/components/admin/AdminHeader.jsx';

const car = normalizeAutoRow({ id: 'car-one', marca: 'Toyota', modelo: 'Corolla', anio: 2023, estado: 'Nuevo', precio: 25000, kilometros: 0, fotos: [] });
const soldAt = '2026-10-09T12:00:00.000Z';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.markSold.mockResolvedValue({ ok: true, sold_at: soldAt });
  mocks.unmarkSold.mockResolvedValue({ ok: true, sold_at: null });
  mocks.permanentlyDelete.mockResolvedValue({ ok: true, cleanupPending: false });
  mocks.restoreAuto.mockResolvedValue({ ok: true, sold_at: soldAt });
  mocks.createAuto.mockResolvedValue({ ok: true });
  mocks.query.mockImplementation(filters => ({
    autos: [{ ...car, sold_at: filters.sold === 'only' || filters.trash === 'only' ? soldAt : null,
      deleted_at: filters.trash === 'only' ? soldAt : null }],
    pagination: { total: 1, page: 1, totalPages: 1 }, loading: false, saving: false, error: '',
    ...mocks,
  }));
});

afterEach(() => vi.restoreAllMocks());

it('protects a dirty new-car form after it is folded and preserves it when navigation is cancelled', async () => {
  const { container } = renderPanel();
  fireEvent.click(screen.getByRole('button', { name: 'Nuevo vehículo' }));
  fireEvent.change(screen.getByLabelText('Marca del borrador'), { target: { value: 'Toyota pendiente' } });
  const details = container.querySelector<HTMLDetailsElement>('#admin-new-car-form');
  assertTestValue(details, "details");
  details.open = false;
  fireEvent(details, new Event('toggle'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Vendidos' })).toBeDefined());
  fireEvent.click(screen.getByRole('button', { name: 'Vendidos' }));
  expect(screen.getByRole('dialog', { name: '¿Guardar antes de salir?' })).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Continuar editando' }));
  expect(screen.getByLabelText<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('Marca del borrador').value).toBe('Toyota pendiente');
  fireEvent.click(screen.getByRole('button', { name: 'Vendidos' }));
  fireEvent.click(screen.getByRole('button', { name: 'Salir sin guardar' }));
  expect(screen.getByRole('button', { name: 'Vendidos' }).getAttribute('aria-pressed')).toBe('true');
});

it('warns on document exit only while the new vehicle has pending changes', () => {
  const { unmount } = renderPanel();
  const unload = () => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; };
  expect(unload()).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Nuevo vehículo' }));
  fireEvent.change(screen.getByLabelText('Marca del borrador'), { target: { value: 'Toyota pendiente' } });
  expect(unload()).toBe(true);
  unmount();
  expect(unload()).toBe(false);
});

const renderPanel = (view: string | null = 'catalog') => render(<MemoryRouter initialEntries={[{ pathname: '/admin', state: view ? { adminView: view } : null }]}><Routes><Route path="/admin" element={<AdminPanel />} /><Route path="/admin/vehiculos" element={<AdminPanel />} /><Route path="/admin/actividad" element={<h1>Actividad del sitio</h1>} /></Routes></MemoryRouter>);

function EditOrigin() {
  const location = useLocation();
  return <output aria-label="Origen de edición">{JSON.stringify(location.state)}</output>;
}

it('abre una URL directa del inventario y conserva su contexto al editar', () => {
  render(<MemoryRouter initialEntries={['/admin/vehiculos?vista=vendidos&q=Toyota&orden=created_asc&pagina=2']}><Routes><Route path="/admin/vehiculos" element={<AdminPanel />} /><Route path="/admin/editar/:id" element={<EditOrigin />} /></Routes></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Vendidos' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('textbox', { name: 'Buscar autos' }).value).toBe('Toyota');
  fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0]);
  const origin = JSON.parse(screen.getByLabelText('Origen de edición').textContent);
  expect(origin.returnTo).toContain('/admin/vehiculos?vista=vendidos&q=Toyota&orden=created_asc');
});

it.each([false, true])('despliega y oculta los filtros de fechas (vendidos: %s)', isSold => {
  const onSortChange = vi.fn();
  render(<MemoryRouter><AdminTable autos={[car]} isSold={isSold} onSortChange={onSortChange} /></MemoryRouter>);
  const label = isSold ? 'Ordenar vendidos' : 'Ordenar publicados';
  expect(screen.queryByRole('group', { name: label })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Mostrar filtros' }));
  fireEvent.click(screen.getByRole('button', { name: `${label}: Última actualización` }));
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Fecha de carga Más antiguos primero' }));
  expect(onSortChange).toHaveBeenCalledWith('created_asc');
  fireEvent.click(screen.getByRole('button', { name: 'Ocultar filtros' }));
  expect(screen.queryByRole('group', { name: label })).toBeNull();
});

describe('inventory sections and sale confirmations', () => {
  it.each(['catalog', 'sold', 'trash'])('returns from %s to the dashboard using the header back button', view => {
    const { container } = renderPanel(view);
    const header = within(requireTestValue(container.querySelector('.admin-dashboard-topbar'), "container.querySelector('.admin-dashboard-topbar')"));
    expect(header.getByRole('button', { name: 'Nuevo vehículo' })).toBeDefined();
    fireEvent.click(header.getByRole('button', { name: 'Volver al inicio' }));
    expect(screen.getByRole('region', { name: 'Resumen general' })).toBeDefined();
    expect(header.queryByRole('button', { name: 'Volver al inicio' })).toBeNull();
    expect(mocks.deleteAuto).not.toHaveBeenCalled();
  });

  it('opens the real dashboard after login and keeps published vehicles one click away', async () => {
    renderPanel(null);
    expect(screen.getByRole('region', { name: 'Resumen general' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Autos publicados' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Inicio del panel' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('navigation', { name: 'Estado de los vehículos' })).toBeNull();
    for (const name of ['Publicados', 'Vendidos', 'Papelera']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    await screen.findByText('46');
    fireEvent.click(screen.getByRole('button', { name: 'Ir a autos' }));
    const inventory = screen.getByRole('region', { name: 'Inventario de vehículos' });
    const stateNavigation = within(inventory).getByRole('navigation', { name: 'Estado de los vehículos' });
    for (const name of ['Publicados', 'Vendidos', 'Papelera']) {
      expect(screen.getAllByRole('button', { name })).toHaveLength(1);
      expect(within(stateNavigation).getByRole('button', { name })).toBeDefined();
    }
    expect(screen.getByRole('heading', { name: 'Autos publicados' })).toBeDefined();
    expect(screen.getAllByRole('button', { name: 'Marcar vendido' })).toHaveLength(2);
  });

  it('keeps the sale date beside the vehicle details in desktop and mobile using the Argentine calendar day', () => {
    const value = '2026-10-10T01:30:00.000Z';
    const { container, rerender } = render(<AdminTable autos={[{ ...car, sold_at: value }]} isSold />);
    expect(screen.queryByRole('columnheader', { name: 'Fecha de venta' })).toBeNull();
    const dates = container.querySelectorAll('time');
    expect(dates).toHaveLength(2);
    dates.forEach(date => {
      expect(date.textContent).toBe('09/10/2026');
      expect(date.getAttribute('datetime')).toBe(value);
    });
    expect(requireTestValue(container.querySelector('.admin-table-mobile .admin-sold-date'), "container.querySelector('.admin-table-mobile .admin-sold-date')").textContent.replace(/\s+/g, ' ').trim()).toBe('Vendido · 09/10/2026');
    expect(requireTestValue(container.querySelector('.admin-table-desktop time'), "container.querySelector('.admin-table-desktop time')").closest('.admin-compact-info')).not.toBeNull();
    rerender(<AdminTable autos={[car]} />);
    expect(screen.queryByRole('columnheader', { name: 'Fecha de venta' })).toBeNull();
    expect(container.querySelector('time')).toBeNull();
  });

  it.each([null, undefined, '', 'invalid-date'])('does not invent a sale date for %s', sold_at => {
    const { container } = render(<AdminTable autos={[{ ...car, sold_at }]} isSold />);
    expect(screen.getAllByText('Vendido · Sin fecha')).toHaveLength(2);
    expect(container.querySelector('time')).toBeNull();
  });

  it('opens the new vehicle form from an archive and keeps it mounted when it is closed', async () => {
    const { container } = renderPanel();
    expect(screen.getAllByRole('button', { name: 'Nuevo vehículo' })).toHaveLength(1);
    expect(within(requireTestValue(container.querySelector('.admin-dashboard-topbar'), "container.querySelector('.admin-dashboard-topbar')")).getByRole('button', { name: 'Nuevo vehículo' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Vendidos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo vehículo' }));
    await waitFor(() => expect(requireTestValue(container.querySelector<HTMLDetailsElement>('#admin-new-car-form'), "container.querySelector<HTMLDetailsElement>('#admin-new-car-form')").open).toBe(true));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sold: 'exclude', trash: 'exclude' }));
    expect(screen.queryByRole('heading', { name: 'Autos publicados' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Volver al inicio' }));
    expect(requireTestValue(container.querySelector<HTMLDetailsElement>('#admin-new-car-form'), "container.querySelector<HTMLDetailsElement>('#admin-new-car-form')").open).toBe(false);
    expect(screen.getByText('Formulario de vehículo')).toBeDefined();
    expect(mocks.deleteAuto).not.toHaveBeenCalled();
  });

  it('keeps a return to the home view available after publishing from the dedicated form', async () => {
    const { container } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo vehículo' }));
    fireEvent.click(within(requireTestValue(container.querySelector<HTMLDetailsElement>('#admin-new-car-form'), "container.querySelector<HTMLDetailsElement>('#admin-new-car-form')")).getByRole('button', { name: 'Publicar vehículo' }));
    await waitFor(() => expect(mocks.createAuto).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Volver al inicio' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Autos publicados' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Volver al inicio' }));
    expect(screen.getByRole('region', { name: 'Resumen general' })).toBeDefined();
  });

  it('has a single inventory search and closes the tools menu with Escape', () => {
    const { container } = renderPanel();
    const searches = screen.getAllByRole('textbox', { name: 'Buscar autos' });
    expect(searches).toHaveLength(1);
    expect(searches[0].closest('.admin-inventory-toolbar')).not.toBeNull();
    expect(container.querySelector('.admin-dashboard-topbar input')).toBeNull();
    const menuButton = screen.getByRole('button', { name: 'Abrir herramientas' });
    expect(within(screen.getByRole('navigation', { name: 'Navegación móvil' })).getByRole('button', { name: 'Abrir herramientas' })).toBe(menuButton);
    expect(container.querySelector('.admin-dashboard-topbar .admin-tools-toggle')).toBeNull();
    fireEvent.click(menuButton);
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    const drawer = screen.getByRole('dialog', { name: 'Accesos rápidos' });
    for (const name of ['Inicio', 'Configurar Carrusel', 'CentroAI (Asesor IA)', 'Ver Informe', 'Cotización del Dólar']) {
      expect(within(drawer).getByRole('button', { name })).toBeDefined();
    }
    expect(within(drawer).getByRole('button', { name: 'Cerrar herramientas' })).toBeDefined();
    expect(within(drawer).getByRole('button', { name: 'Cerrar sesión' }).closest('.admin-sidebar-footer')).not.toBeNull();
    expect(container.querySelector('.admin-dashboard-topbar [aria-label="Cerrar sesión"]')).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('dialog', { name: 'Accesos rápidos' })).toBeNull();
  });

  it('returns from sold vehicles to the dashboard through Inicio', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Vendidos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir herramientas' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Accesos rápidos' })).getByRole('button', { name: 'Inicio' }));
    expect(screen.getByRole('region', { name: 'Resumen general' })).toBeDefined();
    expect(screen.queryByRole('dialog', { name: 'Accesos rápidos' })).toBeNull();
  });

  it('cancels activity navigation without retaining a later analytics scroll, and honors an accepted activity destination', () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      frames.push(callback);
      return frames.length;
    });
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { container } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo vehículo' }));
    const draft = screen.getByRole<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('textbox', { name: 'Marca del borrador' });
    fireEvent.change(draft, { target: { value: 'Toyota' } });
    scrollTo.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Ver actividad' }));
    expect(screen.getByRole('dialog', { name: '¿Guardar antes de salir?' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar editando' }));
    expect(draft.value).toBe('Toyota');
    expect(requireTestValue(container.querySelector<HTMLDetailsElement>('#admin-new-car-form'), "container.querySelector<HTMLDetailsElement>('#admin-new-car-form')").open).toBe(true);
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Ir al inicio' }));
    scrollTo.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Salir sin guardar' }));
    expect(screen.getByRole('region', { name: 'Resumen general' })).toBeDefined();
    act(() => frames.splice(0).forEach(callback => callback(0)));
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Nuevo vehículo' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Marca del borrador' }), { target: { value: 'Ford' } });
    scrollTo.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Ver actividad' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salir sin guardar' }));
    expect(screen.getByRole('heading', { name: 'Actividad del sitio' })).toBeDefined();
    act(() => frames.splice(0).forEach(callback => callback(0)));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('keeps the public-site link in the shortcuts keyboard focus loop', () => {
    render(<MemoryRouter><AdminHeader /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir herramientas' }));
    const drawer = within(screen.getByRole('dialog', { name: 'Accesos rápidos' }));
    const close = drawer.getByRole('button', { name: 'Cerrar herramientas' });
    const publicSite = drawer.getByRole('link', { name: 'Ver sitio web' });
    publicSite.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(publicSite);
  });

  it('offers only the two date orders in published vehicles and resets pagination when changing order', () => {
    const query = mocks.query.getMockImplementation();
    mocks.query.mockImplementation(filters => ({ ...requireTestValue(query, "query")(filters),
      pagination: { total: 36, page: filters.page, totalPages: 3 },
    }));
    renderPanel();
    expect(screen.queryByRole('group', { name: 'Ordenar publicados' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar filtros' }));
    const sort = screen.getByRole('group', { name: 'Ordenar publicados' });
    expect(within(sort).getByRole('button', { name: 'Ordenar publicados: Última actualización' })).toBeDefined();
    expect(within(sort).getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ocultar filtros' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    fireEvent.click(within(sort).getByRole('button'));
    fireEvent.click(within(sort).getByRole('menuitemradio', { name: 'Fecha de carga Más recientes primero' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'created_desc', page: 1 }));
    fireEvent.click(within(sort).getByRole('button'));
    fireEvent.click(within(sort).getByRole('menuitemradio', { name: 'Fecha de carga Más antiguos primero' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'created_asc', page: 1 }));
    fireEvent.click(within(sort).getByRole('button'));
    fireEvent.click(within(sort).getByRole('menuitemradio', { name: 'Última actualización Más antiguos primero' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'published_asc', page: 1 }));
    fireEvent.click(within(sort).getByRole('button'));
    fireEvent.click(within(sort).getByRole('menuitemradio', { name: 'Última actualización Más recientes primero' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'published_desc', page: 1 }));
    expect(requireTestValue(mocks.query.mock.lastCall, "mocks.query.mock.lastCall")[0]).not.toHaveProperty('estado');
  });

  it('keeps the published order when visiting archives and removes all archive selectors', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar filtros' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ordenar publicados: Última actualización' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Fecha de carga Más recientes primero' }));
    for (const view of ['Vendidos', 'Papelera']) {
      fireEvent.click(screen.getByRole('button', { name: view }));
      expect(screen.queryByRole('combobox')).toBeNull();
      expect(screen.queryByRole('group', { name: 'Ordenar publicados' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Mostrar filtros' }));
      expect(screen.getByRole('button', { name: `Ordenar ${view === 'Vendidos' ? 'vendidos' : 'papelera'}: Fecha de carga` })).toBeDefined();
      expect(screen.getByRole('textbox', { name: 'Buscar autos' })).toBeDefined();
      expect(requireTestValue(mocks.query.mock.lastCall, "mocks.query.mock.lastCall")[0].sortBy).toBe('created_desc');
      expect(requireTestValue(mocks.query.mock.lastCall, "mocks.query.mock.lastCall")[0]).not.toHaveProperty('estado');
    }
    fireEvent.click(screen.getByRole('button', { name: 'Publicados' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar filtros' }));
    expect(screen.getByRole('button', { name: 'Ordenar publicados: Fecha de carga' })).toBeDefined();
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'created_desc', page: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Ordenar publicados: Fecha de carga' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Última actualización Más recientes primero' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'published_desc', page: 1 }));
  });

  it('switches between published, sold and trash with exclusive filters and hides the creation form in archives', () => {
    renderPanel();
    expect(screen.queryByText('Formulario de vehículo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Vendidos' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sold: 'only', trash: 'exclude' }));
    expect(screen.queryByText('Formulario de vehículo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Vendidos' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Autos vendidos')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Papelera' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sold: 'exclude', trash: 'only' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publicados' }));
    expect(screen.queryByText('Formulario de vehículo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo vehículo' }));
    expect(screen.getByText('Formulario de vehículo')).toBeDefined();
  });

  it('marks sold only after confirmation and reports success', async () => {
    renderPanel();
    fireEvent.click(screen.getAllByRole('button', { name: 'Marcar vendido' })[0]);
    expect(mocks.markSold).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/sin vencimiento/)).toBeDefined();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Marcar vendido' }));
    await waitFor(() => expect(mocks.markSold).toHaveBeenCalledWith(expect.objectContaining({ id: car.id, estado: 'Nuevo' })));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mocks.toast).toHaveBeenCalledWith('Vehículo guardado como vendido', 'success', 5000, expect.objectContaining({ label: 'Ver vendidos' }));
    expect(mocks.deleteAuto).not.toHaveBeenCalled();
  });

  it('returns a sold vehicle to the public catalog only after confirmation', async () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Vendidos' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Volver al catálogo' })[0]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Volver al catálogo' }));
    await waitFor(() => expect(mocks.unmarkSold).toHaveBeenCalledWith(expect.objectContaining({ id: car.id, sold_at: soldAt })));
    expect(mocks.markSold).not.toHaveBeenCalled();
  });

  it('asks for the condition before republishing a historical sale without a date', async () => {
    mocks.query.mockReturnValue({
      autos: [{ ...car, estado: 'Vendido', sold_at: null }],
      pagination: { total: 1, page: 1, totalPages: 1 }, loading: false, saving: false, error: '',
      ...mocks,
    });
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Vendidos' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Volver al catálogo' })[0]);
    const dialog = within(screen.getByRole('dialog'));
    const confirm = dialog.getByRole<HTMLButtonElement>('button', { name: 'Volver al catálogo' });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(dialog.getByRole('combobox', { name: 'Condición para publicar' }), { target: { value: 'Usado' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(mocks.unmarkSold).toHaveBeenCalledWith(expect.objectContaining({
      id: car.id, republishCondition: 'Usado',
    })));
    expect(mocks.markSold).not.toHaveBeenCalled();
  });

  it('cancels a sale with Escape without changing the vehicle', () => {
    renderPanel();
    fireEvent.click(screen.getAllByRole('button', { name: 'Marcar vendido' })[0]);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mocks.markSold).not.toHaveBeenCalled();
  });

  it('keeps the sale confirmation open when the server rejects a transition', async () => {
    mocks.markSold.mockRejectedValueOnce(new Error('El vehículo cambió de sección.'));
    renderPanel();
    fireEvent.click(screen.getAllByRole('button', { name: 'Marcar vendido' })[0]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Marcar vendido' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('El vehículo cambió de sección.', 'error'));
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('uses the guarded permanent-delete action from the trash', async () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Papelera' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Eliminar' })[0]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(mocks.permanentlyDelete).toHaveBeenCalledWith(expect.objectContaining({ id: car.id })));
    expect(mocks.deleteAuto).not.toHaveBeenCalled();
  });

  it('communicates that restoring a sold vehicle leaves it in the sold archive', async () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Papelera' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Restaurar' })[0]);
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('Vehículo restaurado a Autos vendidos', 'success'));
  });

  it('shows the sold empty state and prevents all actions during a mutation', () => {
    const { rerender } = render(<AdminTable autos={[]} isSold onUnmarkSold={vi.fn()} />);
    expect(screen.getAllByText('Aún no hay autos vendidos').length).toBeGreaterThan(0);
    rerender(<AdminTable autos={[{ ...car, sold_at: soldAt }]} isSold saving onUnmarkSold={vi.fn()} />);
    for (const name of ['Editar', 'Volver al catálogo', 'Eliminar']) {
      screen.getAllByRole<HTMLButtonElement>('button', { name }).forEach(button => expect(button.disabled).toBe(true));
    }
  });
});
