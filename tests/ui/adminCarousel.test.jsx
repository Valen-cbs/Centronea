/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminCarousel from '../../src/pages/AdminCarousel.jsx';
import CarouselSelectionTab from '../../src/components/admin/CarouselSelectionTab.jsx';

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

describe('AdminCarousel View & Filter Features', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renderiza la vista dedicada del carrusel con botón de volver al panel', () => {
    render(<AdminCarousel />);

    // Botones para volver al panel (móvil y desktop)
    const volverButtons = screen.getAllByRole('button', { name: /volver/i });
    expect(volverButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(volverButtons[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/admin');

    // Título principal en la cabecera
    expect(screen.getAllByText('Configurar Carrusel').length).toBeGreaterThanOrEqual(1);

    // NO debe existir el botón "Restablecer por defecto"
    expect(screen.queryByText(/restablecer por defecto/i)).toBeNull();
  });

  it('permite alternar entre la pestaña de selección y la de cronograma', () => {
    render(<AdminCarousel />);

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

    render(<AdminCarousel />);

    // Click en Guardar (desktop)
    const saveButtons = screen.getAllByRole('button', { name: /guardar/i });
    fireEvent.click(saveButtons[saveButtons.length - 1]);

    await waitFor(() => {
      expect(mockUpdateCarouselConfig).toHaveBeenCalled();
    });

    expect(screen.getByText(/¡Configuración de carrusel guardada con éxito!/i)).toBeDefined();
  });

  it('no contiene placeholders con ejemplos (Regla 1 estricta)', () => {
    render(<AdminCarousel />);

    const inputs = screen.getAllByRole('textbox');
    for (const input of inputs) {
      const placeholder = input.getAttribute('placeholder') || '';
      expect(placeholder).not.toMatch(/ej:/i);
      expect(placeholder).not.toMatch(/ejemplo/i);
    }
  });
});
