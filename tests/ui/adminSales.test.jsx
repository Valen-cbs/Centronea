/** @vitest-environment happy-dom */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  query: vi.fn(), markSold: vi.fn(), unmarkSold: vi.fn(), permanentlyDelete: vi.fn(),
  deleteAuto: vi.fn(), restoreAuto: vi.fn(), createAuto: vi.fn(), toast: vi.fn(),
}));
vi.mock('../../src/hooks/useAdminAuth.js', () => ({ useAdminAuth: () => ({ session: { username: 'Administrador' }, logout: vi.fn() }) }));
vi.mock('../../src/hooks/useAdminAutos.js', () => ({ useAdminAutos: filters => mocks.query(filters) }));
vi.mock('../../src/contexts/ToastContext.jsx', () => ({ useToast: () => ({ showToast: mocks.toast }) }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: { get: vi.fn(async (_path, params) => params.view === 'overview'
  ? { total: 46, published: 31, sold: 12, trash: 3 }
  : { google: { status: 'not_configured' }, vercel: { status: 'not_configured' } }) } }));
vi.mock('../../src/components/admin/AutoForm.jsx', () => ({ default: ({ onSubmit }) => <div>Formulario de vehículo<button type="button" onClick={() => onSubmit({ values: {}, newFiles: [] })}>Publicar vehículo</button></div> }));
import AdminPanel from '../../src/pages/AdminPanel.jsx';
import AdminTable from '../../src/components/admin/AdminTable.jsx';

const car = { id: 'car-one', marca: 'Toyota', modelo: 'Corolla', anio: 2023, estado: 'Nuevo', precio: 25000, kilometros: 0, fotos: [] };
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

const renderPanel = (view = 'catalog') => render(<MemoryRouter initialEntries={[{ pathname: '/admin', state: view ? { adminView: view } : null }]}><AdminPanel /></MemoryRouter>);

describe('inventory sections and sale confirmations', () => {
  it.each(['catalog', 'sold', 'trash'])('returns from %s to the dashboard using the header back button', view => {
    const { container } = renderPanel(view);
    const header = within(container.querySelector('.admin-dashboard-topbar'));
    expect(header.getByRole('button', { name: 'Nuevo vehículo', exact: true })).toBeDefined();
    fireEvent.click(header.getByRole('button', { name: 'Volver al inicio', exact: true }));
    expect(screen.getByRole('region', { name: 'Resumen general' })).toBeDefined();
    expect(header.queryByRole('button', { name: 'Volver al inicio', exact: true })).toBeNull();
    expect(mocks.deleteAuto).not.toHaveBeenCalled();
  });

  it('opens the real dashboard after login and keeps published vehicles one click away', async () => {
    renderPanel(null);
    expect(screen.getByRole('region', { name: 'Resumen general' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Autos publicados' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Inicio del panel' }).getAttribute('aria-pressed')).toBe('true');
    await screen.findByText('46');
    fireEvent.click(screen.getByRole('button', { name: 'Publicados', exact: true }));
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
    expect(container.querySelector('.admin-table-mobile .admin-sold-date').textContent.replace(/\s+/g, ' ').trim()).toBe('Vendido · 09/10/2026');
    expect(container.querySelector('.admin-table-desktop time').closest('td').cellIndex).toBe(0);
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
    expect(screen.getAllByRole('button', { name: 'Nuevo vehículo', exact: true })).toHaveLength(1);
    expect(within(container.querySelector('.admin-dashboard-topbar')).getByRole('button', { name: 'Nuevo vehículo', exact: true })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Vendidos', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo vehículo', exact: true }));
    await waitFor(() => expect(container.querySelector('#admin-new-car-form').open).toBe(true));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sold: 'exclude', trash: 'exclude' }));
    expect(screen.queryByRole('heading', { name: 'Autos publicados', exact: true })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Volver al inicio', exact: true }));
    expect(container.querySelector('#admin-new-car-form').open).toBe(false);
    expect(screen.getByText('Formulario de vehículo')).toBeDefined();
    expect(mocks.deleteAuto).not.toHaveBeenCalled();
  });

  it('keeps a return to the home view available after publishing from the dedicated form', async () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo vehículo', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Publicar vehículo', exact: true }));
    await waitFor(() => expect(mocks.createAuto).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Volver al inicio', exact: true })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Autos publicados', exact: true })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Volver al inicio', exact: true }));
    expect(screen.getByRole('region', { name: 'Resumen general', exact: true })).toBeDefined();
  });

  it('has a single inventory search and closes the tools menu with Escape', () => {
    const { container } = renderPanel();
    const searches = screen.getAllByRole('textbox', { name: 'Buscar autos', exact: true });
    expect(searches).toHaveLength(1);
    expect(searches[0].closest('.admin-inventory-toolbar')).not.toBeNull();
    expect(container.querySelector('.admin-dashboard-topbar input')).toBeNull();
    const menuButton = screen.getByRole('button', { name: 'Abrir herramientas', exact: true });
    fireEvent.click(menuButton);
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    const drawer = screen.getByRole('dialog', { name: 'Herramientas', exact: true });
    for (const name of ['Inicio', 'Configurar Carrusel', 'CentroAI (Asesor IA)', 'Ver Informe', 'Cotización del Dólar']) {
      expect(within(drawer).getByRole('button', { name, exact: true })).toBeDefined();
    }
    expect(within(drawer).getByRole('button', { name: 'Cerrar herramientas', exact: true })).toBeDefined();
    expect(within(drawer).getByRole('button', { name: 'Cerrar sesión' }).closest('.admin-sidebar-footer')).not.toBeNull();
    expect(container.querySelector('.admin-dashboard-topbar [aria-label="Cerrar sesión"]')).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('dialog', { name: 'Herramientas', exact: true })).toBeNull();
  });

  it('returns from sold vehicles to the dashboard through Inicio', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Vendidos', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir herramientas', exact: true }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Herramientas' })).getByRole('button', { name: 'Inicio', exact: true }));
    expect(screen.getByRole('region', { name: 'Resumen general' })).toBeDefined();
    expect(screen.queryByRole('dialog', { name: 'Herramientas' })).toBeNull();
  });

  it('offers only the two date orders in published vehicles and resets pagination when changing order', () => {
    const query = mocks.query.getMockImplementation();
    mocks.query.mockImplementation(filters => ({ ...query(filters),
      pagination: { total: 36, page: filters.page, totalPages: 3 },
    }));
    renderPanel();
    const sort = screen.getByRole('group', { name: 'Ordenar publicados' });
    expect(within(sort).getByRole('button', { name: 'Última actualización' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(sort).getAllByRole('button')).toHaveLength(3);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mostrar filtros' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '2', exact: true }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    fireEvent.click(within(sort).getByRole('button', { name: 'Fecha de carga' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'created_desc', page: 1 }));
    fireEvent.click(within(sort).getByRole('button', { name: 'Orden descendente: más recientes primero' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'created_asc', page: 1 }));
    fireEvent.click(within(sort).getByRole('button', { name: 'Última actualización' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'published_asc', page: 1 }));
    fireEvent.click(within(sort).getByRole('button', { name: 'Orden ascendente: más antiguos primero' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'published_desc', page: 1 }));
    expect(mocks.query.mock.lastCall[0]).not.toHaveProperty('estado');
  });

  it('keeps the published order when visiting archives and removes all archive selectors', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Fecha de carga' }));
    for (const view of ['Vendidos', 'Papelera']) {
      fireEvent.click(screen.getByRole('button', { name: view, exact: true }));
      expect(screen.queryByRole('combobox')).toBeNull();
      expect(screen.queryByRole('group', { name: 'Ordenar publicados' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Mostrar filtros' })).toBeNull();
      expect(screen.getByRole('textbox', { name: 'Buscar autos', exact: true })).toBeDefined();
      expect(mocks.query.mock.lastCall[0]).not.toHaveProperty('sortBy');
      expect(mocks.query.mock.lastCall[0]).not.toHaveProperty('estado');
    }
    fireEvent.click(screen.getByRole('button', { name: 'Publicados', exact: true }));
    expect(screen.getByRole('button', { name: 'Fecha de carga' }).getAttribute('aria-pressed')).toBe('true');
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'created_desc', page: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Última actualización' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'published_desc', page: 1 }));
  });

  it('switches between published, sold and trash with exclusive filters and hides the creation form in archives', () => {
    renderPanel();
    expect(screen.getByText('Formulario de vehículo')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Vendidos' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sold: 'only', trash: 'exclude' }));
    expect(screen.queryByText('Formulario de vehículo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Vendidos' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Autos vendidos')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Papelera' }));
    expect(mocks.query).toHaveBeenLastCalledWith(expect.objectContaining({ sold: 'exclude', trash: 'only' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publicados' }));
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
      screen.getAllByRole('button', { name }).forEach(button => expect(button.disabled).toBe(true));
    }
  });
});
