/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AdminTrashTable from '../../src/components/admin/AdminTrashTable.jsx';

describe('AdminTrashTable Component (Responsive & Retention Invariants)', () => {
  const now = new Date('2026-09-25T12:00:00.000Z').getTime();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Date, 'now').mockReturnValue(now);
  });

  const sampleTrashCars = [
    {
      id: 'trash-car-1',
      marca: 'Volkswagen',
      modelo: 'Golf GTI',
      anio: 2021,
      kilometros: 35000,
      precio: 32000,
      precio_ars: null,
      estado: 'Usado',
      fotos: ['https://r2.centronea.com/golf.webp'],
      fotos_total: 1,
      // Eliminado hace 4 días (2026-09-21T12:00:00.000Z) -> Quedan 26 días
      deleted_at: '2026-09-21T12:00:00.000Z',
    },
    {
      id: 'trash-car-2',
      marca: 'Toyota',
      modelo: 'Corolla Cross',
      anio: 2023,
      kilometros: 12000,
      precio: 29000,
      precio_ars: null,
      estado: 'Usado',
      fotos: ['https://r2.centronea.com/corolla.webp'],
      fotos_total: 1,
      // Eliminado hace 27 días (2026-08-29T12:00:00.000Z) -> Quedan 3 días (isExpiringSoon)
      deleted_at: '2026-08-29T12:00:00.000Z',
    },
    {
      id: 'trash-car-3',
      marca: 'Fiat',
      modelo: 'Cronos',
      anio: 2022,
      kilometros: 50000,
      precio: 14000,
      precio_ars: null,
      estado: 'Usado',
      fotos: [],
      fotos_total: 0,
      // Eliminado hace 31 días -> Purga inminente
      deleted_at: '2026-08-25T12:00:00.000Z',
    },
  ];

  it('renderiza el estado vacío con botón de volver al inventario cuando no hay autos', () => {
    const onBackMock = vi.fn();
    render(<AdminTrashTable autos={[]} onBack={onBackMock} />);

    expect(screen.getByText('La papelera está vacía')).toBeDefined();
    expect(screen.getByText(/No hay vehículos eliminados en este momento/i)).toBeDefined();

    const backButtons = screen.getAllByRole('button', { name: /volver a autos publicados/i });
    expect(backButtons.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(backButtons[0]);
    expect(onBackMock).toHaveBeenCalledTimes(1);
  });

  it('calcula y muestra dinámicamente los días de retención restantes según deleted_at', () => {
    render(<AdminTrashTable autos={sampleTrashCars} onBack={vi.fn()} />);

    // Auto 1 (hace 4 días): 26 días restantes
    expect(screen.getAllByText(/26 día(s)? restantes|26d restantes/i).length).toBeGreaterThanOrEqual(1);

    // Auto 2 (hace 27 días): 3 días restantes (alerta de expiración)
    expect(screen.getAllByText(/3 día(s)? restantes|3d restantes/i).length).toBeGreaterThanOrEqual(1);

    // Auto 3 (hace 31 días): Purga inminente
    expect(screen.getAllByText(/Purga inminente/i).length).toBeGreaterThanOrEqual(1);
  });

  it('pasa props correctas a PriceDisplay y muestra únicamente el año del auto', () => {
    render(<AdminTrashTable autos={sampleTrashCars} onBack={vi.fn()} />);

    // Precio formateado de Golf GTI: US$ 32.000
    expect(screen.getAllByText(/US\$\s*32\.000/).length).toBeGreaterThanOrEqual(1);

    // Año del Golf GTI visible (año 2021)
    expect(screen.getAllByText(/2021/).length).toBeGreaterThanOrEqual(1);

    // No debe mostrar texto de kilometraje ni estado en la papelera
    expect(screen.queryByText(/35\.000\s*km/)).toBeNull();
  });

  it('dispara onRestore al hacer clic en Restaurar', () => {
    const onRestoreMock = vi.fn();
    render(
      <AdminTrashTable
        autos={sampleTrashCars}
        onRestore={onRestoreMock}
        onBack={vi.fn()}
      />
    );

    const restoreButtons = screen.getAllByRole('button', { name: /restaurar/i });
    expect(restoreButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(restoreButtons[0]);
    expect(onRestoreMock).toHaveBeenCalledWith(sampleTrashCars[0]);
  });

  it('dispara onPermanentDelete al hacer clic en Eliminar', () => {
    const onDeleteMock = vi.fn();
    render(
      <AdminTrashTable
        autos={sampleTrashCars}
        onPermanentDelete={onDeleteMock}
        onBack={vi.fn()}
      />
    );

    const deleteButtons = screen.getAllByRole('button', { name: /eliminar/i });
    expect(deleteButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(deleteButtons[0]);
    expect(onDeleteMock).toHaveBeenCalledWith(sampleTrashCars[0]);
  });

  it('dispara onEmptyTrash al hacer clic en Vaciar papelera', () => {
    const onEmptyMock = vi.fn();
    render(
      <AdminTrashTable
        autos={sampleTrashCars}
        onEmptyTrash={onEmptyMock}
        onBack={vi.fn()}
      />
    );

    const emptyButtons = screen.getAllByRole('button', { name: /vaciar/i });
    expect(emptyButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(emptyButtons[0]);
    expect(onEmptyMock).toHaveBeenCalledTimes(1);
  });

  it('dispara onBack desde el botón de volver de la cabecera', () => {
    const onBackMock = vi.fn();
    render(
      <AdminTrashTable
        autos={sampleTrashCars}
        onBack={onBackMock}
      />
    );

    const backButtons = screen.getAllByRole('button', { name: /volver a autos publicados/i });
    expect(backButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(backButtons[0]);
    expect(onBackMock).toHaveBeenCalledTimes(1);
  });

  it('muestra la leyenda breve de 30 días y no muestra el contador de autos borrados en la cabecera', () => {
    render(<AdminTrashTable autos={sampleTrashCars} onBack={vi.fn()} />);

    // Leyenda breve presente
    expect(screen.getAllByText('Se eliminan a los 30 días.').length).toBeGreaterThanOrEqual(1);

    // No debe tener los textos largos explicativos anteriores
    expect(screen.queryByText(/antes de su purga definitiva/i)).toBeNull();
    expect(screen.queryByText(/antes de purgarse definitivamente/i)).toBeNull();

    // No debe mostrar el badge de cantidad de autos borrados
    expect(screen.queryByText(/3 autos/i)).toBeNull();
  });

  it('muestra la fecha compacta en móvil y la fecha completa en desktop', () => {
    render(<AdminTrashTable autos={sampleTrashCars} onBack={vi.fn()} />);

    // En móvil debe mostrar la fecha compacta "Eliminado: 21/09"
    expect(screen.getByText('Eliminado: 21/09')).toBeDefined();

    // En desktop debe mostrar la fecha completa "21/09/2026"
    expect(screen.getByText('21/09/2026')).toBeDefined();
  });

  it('usa miniaturas compactas y object-cover en las tarjetas móviles y de escritorio', () => {
    const { container } = render(<AdminTrashTable autos={sampleTrashCars} onBack={vi.fn()} />);

    // Miniaturas compactas en móvil y escritorio: h-12 w-16
    const mobileThumbContainers = container.querySelectorAll('.lg\\:hidden .h-12.w-16');
    expect(mobileThumbContainers.length).toBeGreaterThanOrEqual(2);

    // Miniaturas desktop: h-12 w-16
    const desktopThumbContainers = container.querySelectorAll('.hidden.lg\\:block .h-12.w-16');
    expect(desktopThumbContainers.length).toBeGreaterThanOrEqual(2);

    // Todas las imágenes deben tener object-cover para preservar proporción y llenar el contenedor
    const images = screen.getAllByRole('img');
    expect(images.length).toBeGreaterThanOrEqual(2);
    images.forEach((img) => {
      expect(img.className).toContain('object-cover');
    });
  });

  it('renderiza las pestañas de estado (Todos, 0km, Usados) y el selector de ordenamiento idénticos a autos publicados', () => {
    const onEstadoChange = vi.fn();
    const onSortChange = vi.fn();
    render(
      <AdminTrashTable
        autos={sampleTrashCars}
        estado="Todos"
        onEstadoChange={onEstadoChange}
        sortBy="published_desc"
        onSortChange={onSortChange}
      />
    );

    // SegmentedTabs presentes
    expect(screen.getByRole('tab', { name: 'Todos' })).toBeDefined();
    expect(screen.getByRole('tab', { name: '0km' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Usados' })).toBeDefined();

    // SortSelect presente
    const sortSelect = screen.getByRole('combobox', { name: /criterio de ordenamiento/i });
    expect(sortSelect).toBeDefined();
    expect(sortSelect.value).toBe('published_desc');

    fireEvent.click(screen.getByRole('tab', { name: '0km' }));
    expect(onEstadoChange).toHaveBeenCalledWith('Nuevo');

    fireEvent.change(sortSelect, { target: { value: 'price_desc' } });
    expect(onSortChange).toHaveBeenCalledWith('price_desc');
  });

  it('muestra mensaje informativo de filtros cuando no hay resultados en la papelera con búsqueda o estado activo', () => {
    render(
      <AdminTrashTable
        autos={[]}
        searchValue="Corolla"
        estado="Nuevo"
      />
    );
    expect(screen.getByText('No encontramos autos en la papelera')).toBeDefined();
    expect(screen.getByText('Probá con otra marca, modelo, año o estado.')).toBeDefined();
  });

  it('renderiza SearchBar en la barra si showSearch es true y dispara onSearch al enviar', () => {
    const onSearchMock = vi.fn();
    render(
      <AdminTrashTable
        autos={sampleTrashCars}
        showSearch={true}
        searchValue="Golf"
        onSearch={onSearchMock}
      />
    );

    const searchInput = screen.getByRole('textbox', { name: /buscar autos/i });
    expect(searchInput).toBeDefined();
    expect(searchInput.value).toBe('Golf');

    fireEvent.change(searchInput, { target: { value: 'Toyota' } });
    fireEvent.submit(searchInput.closest('form'));
    expect(onSearchMock).toHaveBeenCalledWith('Toyota');
  });
});
