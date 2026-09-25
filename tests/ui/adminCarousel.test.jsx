/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminCarousel from '../../src/pages/AdminCarousel.jsx';
import CarouselSelectionTab from '../../src/components/admin/CarouselSelectionTab.jsx';
import { ToastProvider } from '../../src/contexts/ToastContext.jsx';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

const sampleAutos = [
  { id: '1', marca: 'Toyota', modelo: 'Corolla', anio: 2022, precio: 22000, precio_ars: 25000000, estado: 'Usado', fotos: ['/car1.jpg'] },
  { id: '2', marca: 'Ford', modelo: 'Ranger', anio: 2023, precio: 38000, precio_ars: 43000000, estado: 'Nuevo', fotos: ['/car2.jpg'] },
  { id: '3', marca: 'Volkswagen', modelo: 'Amarok', anio: 2021, precio: 30000, precio_ars: 34000000, estado: 'Usado', fotos: ['/car3.jpg'] },
  { id: '4', marca: 'Toyota', modelo: 'Hilux', anio: 2024, precio: 45000, precio_ars: 51000000, estado: 'Nuevo', fotos: ['/car4.jpg'] },
];

const mockUpdateCarouselConfig = vi.fn();
const mockCarouselConfig = {
  initialCars: [sampleAutos[0], sampleAutos[1], sampleAutos[2]],
  savedAt: 12345678,
};

const mockConfigValue = {
  carouselConfig: mockCarouselConfig,
  updateCarouselConfig: mockUpdateCarouselConfig,
  usdToArsRate: 1150,
};

vi.mock('../../src/hooks/useAutosCatalog.js', () => ({
  useAutosCatalog: () => ({
    autos: sampleAutos,
    loading: false,
  }),
}));

vi.mock('../../src/contexts/ConfigContext.jsx', () => ({
  useConfig: () => mockConfigValue,
}));

const renderAdminCarousel = (ui = <AdminCarousel />) =>
  render(
    <ToastProvider>
      {ui}
    </ToastProvider>
  );

describe('AdminCarousel View & Filter Features', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renderiza la vista dedicada del carrusel con botón de volver al panel', () => {
    renderAdminCarousel();

    // Botones para volver al panel (móvil y desktop)
    const volverButtons = screen.getAllByRole('button', { name: /volver/i });
    expect(volverButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(volverButtons[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');

    // Título principal en la cabecera
    expect(screen.getAllByText('Configurar Carrusel').length).toBeGreaterThanOrEqual(1);

    // NO debe existir el botón "Restablecer por defecto" ni el badge "Rotación 6h / 24h"
    expect(screen.queryByText(/restablecer por defecto/i)).toBeNull();
    expect(screen.queryByText(/rotación 6h \/ 24h/i)).toBeNull();
  });

  it('permite alternar entre la pestaña de selección y la de cronograma', () => {
    renderAdminCarousel();

    const scheduleTabBtn = screen.getByRole('button', { name: /cronograma/i });
    fireEvent.click(scheduleTabBtn);

    expect(screen.getByText(/Regla de Hora Pico/i)).toBeDefined();
    expect(screen.getByText(/Modo de Prueba/i)).toBeDefined();

    const selectionTabBtn = screen.getByRole('button', { name: /selección de autos/i });
    fireEvent.click(selectionTabBtn);

    expect(screen.getByPlaceholderText('Buscar por marca, modelo o año...')).toBeDefined();
  });

  it('permite filtrar por estado, marca y búsqueda textual en CarouselSelectionTab', () => {
    const onSearchChange = vi.fn();
    const onEstadoChange = vi.fn();
    const onMarcaChange = vi.fn();
    const onSortChange = vi.fn();
    const onOnlySelectedChange = vi.fn();
    const onResetFilters = vi.fn();
    const onToggleCar = vi.fn();

    render(
      <CarouselSelectionTab
        searchQuery=""
        onSearchChange={onSearchChange}
        estadoFilter="Todos"
        onEstadoChange={onEstadoChange}
        marcaFilter=""
        onMarcaChange={onMarcaChange}
        availableBrands={['Ford', 'Toyota', 'Volkswagen']}
        sortBy="price_desc"
        onSortChange={onSortChange}
        onlySelected={false}
        onOnlySelectedChange={onOnlySelectedChange}
        onResetFilters={onResetFilters}
        hasActiveFilters={true}
        loading={false}
        filteredAutos={sampleAutos}
        selectedCars={[sampleAutos[0]]}
        onToggleCar={onToggleCar}
      />
    );

    // Búsqueda
    const searchInput = screen.getByPlaceholderText('Buscar por marca, modelo o año...');
    fireEvent.change(searchInput, { target: { value: 'Hilux' } });
    expect(onSearchChange).toHaveBeenCalledWith('Hilux');

    // Estado 0km / Nuevos
    const nuevoBtn = screen.getByRole('button', { name: /0km \/ nuevos/i });
    fireEvent.click(nuevoBtn);
    expect(onEstadoChange).toHaveBeenCalledWith('Nuevo');

    // Marca
    const brandSelect = screen.getByDisplayValue('Todas las marcas');
    fireEvent.change(brandSelect, { target: { value: 'Toyota' } });
    expect(onMarcaChange).toHaveBeenCalledWith('Toyota');

    // Solo seleccionados
    const onlySelectedBtn = screen.getByRole('button', { name: /solo seleccionados/i });
    fireEvent.click(onlySelectedBtn);
    expect(onOnlySelectedChange).toHaveBeenCalledWith(true);

    // Limpiar filtros
    const resetBtn = screen.getByRole('button', { name: /limpiar filtros/i });
    fireEvent.click(resetBtn);
    expect(onResetFilters).toHaveBeenCalled();

    // Comprobar que NO hay botón de restablecer por defecto
    expect(screen.queryByText(/restablecer por defecto/i)).toBeNull();
  });

  it('permite guardar la configuración cuando se tienen al menos 3 vehículos seleccionados', async () => {
    mockUpdateCarouselConfig.mockResolvedValueOnce({ ok: true });

    renderAdminCarousel();

    // Click en Guardar (desktop)
    const saveButtons = screen.getAllByRole('button', { name: /guardar/i });
    fireEvent.click(saveButtons[saveButtons.length - 1]);

    await waitFor(() => {
      expect(mockUpdateCarouselConfig).toHaveBeenCalled();
      expect(screen.getByText(/Carrusel actualizado correctamente/i)).toBeDefined();
    });
  });

  it('permite guardar desde la cabecera móvil (botón sticky visible en mobile)', async () => {
    mockUpdateCarouselConfig.mockResolvedValueOnce({ ok: true });

    const { container } = renderAdminCarousel();

    // Localizar la cabecera móvil con clase sm:hidden sticky
    const mobileHeader = container.querySelector('header.sm\\:hidden');
    expect(mobileHeader).not.toBeNull();
    expect(mobileHeader.className).toContain('sticky');

    // Botón Guardar en mobile
    const mobileSaveBtn = mobileHeader.querySelector('button:last-of-type');
    expect(mobileSaveBtn).not.toBeNull();
    expect(mobileSaveBtn.textContent).toContain('Guardar');

    fireEvent.click(mobileSaveBtn);

    await waitFor(() => {
      expect(mockUpdateCarouselConfig).toHaveBeenCalled();
      expect(screen.getByText(/Carrusel actualizado correctamente/i)).toBeDefined();
    });
  });

  it('la barra inferior es visible en mobile (sin clase hidden) y muestra Guardar Configuración', () => {
    const { container } = renderAdminCarousel();

    // La barra inferior no debe tener "hidden"
    const bottomBar = container.querySelector('.flex.flex-col.sm\\:flex-row');
    expect(bottomBar).not.toBeNull();
    expect(bottomBar.className).not.toContain('hidden');

    expect(screen.getByRole('button', { name: /guardar configuración/i })).toBeDefined();
  });

  it('rechaza guardar si hay menos de 3 vehículos seleccionados y muestra advertencia', async () => {
    renderAdminCarousel();

    // Deseleccionar un vehículo haciendo click en su checkbox (pasa de 3 a 2 seleccionados)
    const checkboxes = screen.getAllByRole('checkbox');
    const checkedBoxes = checkboxes.filter((cb) => cb.checked);
    if (checkedBoxes.length > 0) {
      fireEvent.click(checkedBoxes[0]);
    }

    // Intentar guardar
    const saveButtons = screen.getAllByRole('button', { name: /guardar/i });
    fireEvent.click(saveButtons[0]);

    // No debe llamar a updateCarouselConfig
    expect(mockUpdateCarouselConfig).not.toHaveBeenCalled();

    // Debe mostrar mensaje de error / advertencia
    expect(screen.getByText(/Debes seleccionar al menos 3 vehículos/i)).toBeDefined();
  });

  it('maneja errores de red de forma resiliente si updateCarouselConfig falla sin dejar la UI bloqueada', async () => {
    mockUpdateCarouselConfig.mockRejectedValueOnce(new Error('Fallo de red'));

    renderAdminCarousel();

    const saveButtons = screen.getAllByRole('button', { name: /guardar/i });
    fireEvent.click(saveButtons[saveButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText(/Ocurrió un error al guardar la configuración del carrusel/i)).toBeDefined();
    });

    // La UI no debe quedar en estado de loading infinito (los botones no deben estar bloqueados)
    const activeSaveBtn = screen.getByRole('button', { name: /guardar configuración/i });
    expect(activeSaveBtn.getAttribute('disabled')).toBeNull();
  });

  it('no contiene placeholders con ejemplos (Regla 1 estricta)', () => {
    renderAdminCarousel();

    const inputs = screen.getAllByRole('textbox');
    for (const input of inputs) {
      const placeholder = input.getAttribute('placeholder') || '';
      expect(placeholder).not.toMatch(/ej:/i);
      expect(placeholder).not.toMatch(/ejemplo/i);
    }
  });

  it('los controles de filtros poseen la estructura modular y la clase filter-select para móviles', () => {
    const { container } = renderAdminCarousel();

    // Selectores con clase filter-select
    const filterSelects = container.querySelectorAll('select.filter-select');
    expect(filterSelects.length).toBeGreaterThanOrEqual(1);

    // Barra de estado con 3 columnas en móvil
    const estadoBar = container.querySelector('.grid.grid-cols-3');
    expect(estadoBar).not.toBeNull();

    // Las pestañas superiores poseen flex-1 para equilibrarse en móviles
    const tabButtons = container.querySelectorAll('div.border-b button');
    for (const btn of tabButtons) {
      expect(btn.className).toContain('flex-1');
    }
  });

  it('detecta cambios sin guardar y abre el modal de confirmación al intentar volver', async () => {
    mockUpdateCarouselConfig.mockResolvedValue({ ok: true });
    renderAdminCarousel();

    // Al inicio, sin cambios, hacer click en volver debe navegar directamente
    const volverButtons = screen.getAllByRole('button', { name: /volver/i });
    fireEvent.click(volverButtons[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');

    // Modificar la selección agregando un cuarto auto
    const checkboxes = screen.getAllByRole('checkbox');
    const uncheckedBox = checkboxes.find((cb) => !cb.checked);
    expect(uncheckedBox).toBeDefined();
    fireEvent.click(uncheckedBox);

    // Debe mostrar la advertencia visual de cambios sin guardar
    expect(screen.getByText(/cambios sin guardar/i)).toBeDefined();

    // Intentar volver ahora debe abrir el modal compacto
    fireEvent.click(volverButtons[0]);
    expect(screen.getByRole('button', { name: /salir sin guardar/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /continuar editando/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /guardar y salir/i })).toBeDefined();

    // Botón Continuar editando cierra el modal
    const continueBtn = screen.getByRole('button', { name: /continuar editando/i });
    fireEvent.click(continueBtn);
    expect(screen.queryByRole('button', { name: /salir sin guardar/i })).toBeNull();

    // Reabrir modal y hacer click en Salir sin guardar
    fireEvent.click(volverButtons[0]);
    const discardBtn = screen.getByRole('button', { name: /salir sin guardar/i });
    fireEvent.click(discardBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');
  });

  it('permite guardar y salir directamente desde el modal de cambios sin guardar', async () => {
    mockUpdateCarouselConfig.mockResolvedValueOnce({ ok: true });
    renderAdminCarousel();

    // Modificar selección
    const checkboxes = screen.getAllByRole('checkbox');
    const uncheckedBox = checkboxes.find((cb) => !cb.checked);
    fireEvent.click(uncheckedBox);

    // Click en volver abre modal
    const volverButtons = screen.getAllByRole('button', { name: /volver/i });
    fireEvent.click(volverButtons[0]);

    // Click en Guardar y salir
    const saveAndExitBtn = screen.getByRole('button', { name: /guardar y salir/i });
    fireEvent.click(saveAndExitBtn);

    await waitFor(() => {
      expect(mockUpdateCarouselConfig).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith('/admin');
    });
  });
});


