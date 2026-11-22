import { assertTestValue, requireTestValue } from '../helpers/requireTestValue.js';
import { TestRouter as MemoryRouter } from '../helpers/TestRouter.jsx';
/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { normalizeAutoRow } from '../../src/lib/carNormalizer.js';
import AdminCarEdit from '../../src/pages/AdminCarEdit.jsx';
import * as carService from '../../src/services/carService.js';
import * as autoDetailHook from '../../src/hooks/useAutoDetail.js';
import * as authHook from '../../src/hooks/useAdminAuth.js';

const mockNavigate = vi.fn();
const mockShowToast = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../src/contexts/ToastContext.jsx', () => ({
  useToast: () => ({
    showToast: mockShowToast,
  }),
}));

describe('AdminCarEdit View - Pantalla Dedicada de Edición', () => {
  const mockCar = normalizeAutoRow({
    id: 'car-123',
    marca: 'Toyota',
    modelo: 'Corolla',
    anio: 2022,
    kilometros: 35000,
    precio: 20000,
    precio_ars: null,
    estado: 'Usado',
    descripcion: 'Excelente estado',
    fotos: ['https://pub-af6ef44dc4734a1194252c21c7bf52e8.r2.dev/foto1.webp'],
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('warns on reload with dirty edits, allows an explicit logout and rearms the warning afterwards', () => {
    const unload = () => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; };
    const logout = vi.fn(() => expect(unload()).toBe(false));
    const auth = vi.spyOn(authHook, 'useAdminAuth').mockReturnValue({ session: null, isAuthenticated: true, login: vi.fn(), logout });
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({ auto: mockCar, loading: false, error: '', refetch: vi.fn() });
    const { unmount } = render(<MemoryRouter initialEntries={['/admin/editar/car-123']}><Routes><Route path="/admin/editar/:id" element={<AdminCarEdit />} /></Routes></MemoryRouter>);
    expect(unload()).toBe(false);
    fireEvent.change(screen.getByRole('textbox', { name: 'Marca *' }), { target: { value: 'Toyota pendiente' } });
    expect(unload()).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'Marca *' }), { target: { value: 'Toyota' } });
    expect(unload()).toBe(false);
    fireEvent.change(screen.getByRole('textbox', { name: 'Marca *' }), { target: { value: 'Toyota pendiente' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salir sin guardar' }));
    expect(logout).toHaveBeenCalledOnce();
    expect(unload()).toBe(true);
    unmount();
    expect(unload()).toBe(false);
    auth.mockRestore();
  });

  it('protects unsaved edits when signing out from the sidebar', () => {
    const logout = vi.fn();
    const auth = vi.spyOn(authHook, 'useAdminAuth').mockReturnValue({ session: null, isAuthenticated: true, login: vi.fn(), logout });
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({ auto: mockCar, loading: false, error: '', refetch: vi.fn() });
    render(<MemoryRouter initialEntries={['/admin/editar/car-123']}><Routes><Route path="/admin/editar/:id" element={<AdminCarEdit />} /></Routes></MemoryRouter>);
    const brand = screen.getByRole<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('textbox', { name: 'Marca *' });
    fireEvent.change(brand, { target: { value: 'Toyota modificada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(logout).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Accesos rápidos' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar editando' }));
    expect(brand.value).toBe('Toyota modificada');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salir sin guardar' }));
    expect(logout).toHaveBeenCalledWith('/');
    auth.mockRestore();
  });

  it('asks before navigating to another tool with edits and preserves the form when continuing', () => {
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({ auto: mockCar, loading: false, error: '', refetch: vi.fn() });
    const { container } = render(<MemoryRouter initialEntries={['/admin/editar/car-123']}><Routes><Route path="/admin/editar/:id" element={<AdminCarEdit />} /></Routes></MemoryRouter>);
    const brand = container.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input[type="text"]');
    assertTestValue(brand, "brand");
    fireEvent.change(brand, { target: { value: 'Toyota modificada' } });
    mockNavigate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Configurar Carrusel' }));
    expect(screen.getByRole('dialog')).toBeDefined();
    expect(mockNavigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar editando' }));
    expect(brand.value).toBe('Toyota modificada');
  });

  it.each(['publicados', 'vendidos', 'papelera'])('regresa a %s con la búsqueda, el orden y la página originales', view => {
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({ auto: mockCar, loading: false, error: '', refetch: vi.fn() });
    const returnTo = `/admin/vehiculos?vista=${view}&q=Toyota&orden=created_asc&pagina=2`;
    render(<MemoryRouter initialEntries={[{ pathname: '/admin/editar/car-123', state: { returnTo, inventoryScroll: 480 } }]}><Routes><Route path="/admin/editar/:id" element={<AdminCarEdit />} /></Routes></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Volver al panel' }));
    expect(mockNavigate).toHaveBeenCalledWith(returnTo, { state: { inventoryScroll: 480 } });
  });

  it('muestra estado de carga mientras obtiene el vehículo', () => {
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: null,
      refetch: vi.fn(),
      loading: true,
      error: '',
    });

    render(
      <MemoryRouter initialEntries={['/admin/editar/car-123']}>
        <Routes>
          <Route path="/admin/editar/:id" element={<AdminCarEdit />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByText('Editar vehículo')).toBeNull();
  });

  it('muestra mensaje de error si el vehículo no existe', () => {
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: null,
      refetch: vi.fn(),
      loading: false,
      error: 'El vehículo no fue encontrado.',
    });

    render(
      <MemoryRouter initialEntries={['/admin/editar/car-999']}>
        <Routes>
          <Route path="/admin/editar/:id" element={<AdminCarEdit />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('El vehículo no fue encontrado.')).toBeTruthy();
    const backBtn = screen.getByRole('button', { name: /Volver a autos/i });
    fireEvent.click(backBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/admin/vehiculos', { state: { inventoryScroll: undefined } });
  });

  it('renderiza la cabecera sobria y el formulario con los datos del vehículo', () => {
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: mockCar,
      refetch: vi.fn(),
      loading: false,
      error: '',
    });

    const { container } = render(
      <MemoryRouter initialEntries={['/admin/editar/car-123']}>
        <Routes>
          <Route path="/admin/editar/:id" element={<AdminCarEdit />} />
        </Routes>
      </MemoryRouter>
    );

    expect(requireTestValue(container.querySelector('main'), "container.querySelector('main')").className).toContain('admin-desktop-wide');

    expect(screen.getAllByRole('heading', { level: 1, name: 'Editar vehículo' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: /Volver/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Editar con voz')).toBeTruthy();
    expect(screen.getByDisplayValue('Toyota')).toBeTruthy();
    expect(screen.getByDisplayValue('Corolla')).toBeTruthy();
  });

  it('vuelve al inventario al hacer clic en Cancelar o Volver', () => {
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: mockCar,
      refetch: vi.fn(),
      loading: false,
      error: '',
    });

    render(
      <MemoryRouter initialEntries={['/admin/editar/car-123']}>
        <Routes>
          <Route path="/admin/editar/:id" element={<AdminCarEdit />} />
        </Routes>
      </MemoryRouter>
    );

    const backBtns = screen.getAllByRole('button', { name: /Volver/i });
    fireEvent.click(backBtns[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/admin/vehiculos', { state: { inventoryScroll: undefined } });

    const cancelBtns = screen.getAllByRole('button', { name: /Cancelar edición/i });
    fireEvent.click(cancelBtns[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/admin/vehiculos', { state: { inventoryScroll: undefined } });
  });

  it('guarda los cambios y navega al inventario con toast de confirmación', async () => {
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: mockCar,
      refetch: vi.fn(),
      loading: false,
      error: '',
    });
    vi.spyOn(carService, 'saveCar').mockResolvedValue({ ok: true, version: null });

    render(
      <MemoryRouter initialEntries={['/admin/editar/car-123']}>
        <Routes>
          <Route path="/admin/editar/:id" element={<AdminCarEdit />} />
        </Routes>
      </MemoryRouter>
    );

    const submitBtn = screen.getByRole('button', { name: /Guardar cambios/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(carService.saveCar).toHaveBeenCalled();
      expect(mockShowToast).toHaveBeenCalledWith('Cambios guardados correctamente', 'success');
      expect(mockNavigate).toHaveBeenCalledWith('/admin/vehiculos', { state: { inventoryScroll: undefined } });
    });
  });

  it('restablece la posición vertical de la pantalla arriba de todo (top: 0) al montar', () => {
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: mockCar,
      refetch: vi.fn(),
      loading: false,
      error: '',
    });

    render(
      <MemoryRouter initialEntries={['/admin/editar/car-123']}>
        <Routes>
          <Route path="/admin/editar/:id" element={<AdminCarEdit />} />
        </Routes>
      </MemoryRouter>
    );

    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
    scrollToSpy.mockRestore();
  });

  it('no desmonta el formulario ni salta al inicio si ocurre una revalidación en segundo plano (loading con auto ya cargado)', () => {
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: mockCar,
      refetch: vi.fn(),
      loading: true,
      error: '',
    });

    render(
      <MemoryRouter initialEntries={['/admin/editar/car-123']}>
        <Routes>
          <Route path="/admin/editar/:id" element={<AdminCarEdit />} />
        </Routes>
      </MemoryRouter>
    );

    // Debe seguir mostrando el formulario intacto y NO la pantalla en blanco o spinner
    expect(screen.getByDisplayValue('Toyota')).toBeTruthy();
    expect(screen.getByDisplayValue('Corolla')).toBeTruthy();
  });
});
