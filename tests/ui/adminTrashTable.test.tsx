/**
 * @vitest-environment happy-dom
 */
import { requireTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { normalizeAutoRow } from '../../src/lib/carNormalizer.js';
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
  ].map(row => normalizeAutoRow(row));

  it('renderiza el estado vacío sin acceso redundante a publicados', () => {
    render(<AdminTrashTable autos={[]} />);
    expect(screen.getByText('La papelera está vacía')).toBeDefined();
    expect(screen.getByText(/No hay vehículos eliminados en este momento/i)).toBeDefined();
    expect(screen.queryByRole('button', { name: /volver a autos publicados/i })).toBeNull();
  });

  it('calcula y muestra dinámicamente los días de retención restantes según deleted_at', () => {
    render(<AdminTrashTable autos={sampleTrashCars} />);

    // Auto 1 (hace 4 días): 26 días restantes
    expect(screen.getAllByText(/26 día(s)? restantes|26d restantes/i).length).toBeGreaterThanOrEqual(1);

    // Auto 2 (hace 27 días): 3 días restantes (alerta de expiración)
    expect(screen.getAllByText(/3 día(s)? restantes|3d restantes/i).length).toBeGreaterThanOrEqual(1);

    // Auto 3 (hace 31 días): Purga inminente
    expect(screen.getAllByText(/Purga inminente/i).length).toBeGreaterThanOrEqual(1);
  });

  it('conserva precio, año, kilometraje y galería sin etiqueta de estado en las filas compactas', () => {
    render(<AdminTrashTable autos={sampleTrashCars} />);

    // Precio formateado de Golf GTI: US$ 32.000
    expect(screen.getAllByText(/US\$\s*32\.000/).length).toBeGreaterThanOrEqual(1);

    // Año del Golf GTI visible (año 2021)
    expect(screen.getAllByText(/2021/).length).toBeGreaterThanOrEqual(1);

    expect(screen.getAllByText(/35\.000\s*km/)).toHaveLength(2);
    expect(screen.queryByText('Usado')).toBeNull();
    expect(document.querySelector('.admin-trash-desktop .admin-compact-row .admin-vehicle-photo-count')).toBeNull();
    expect(requireTestValue(document.querySelector('.admin-trash-desktop .admin-compact-year'), "document.querySelector('.admin-trash-desktop .admin-compact-year')").textContent).toMatch(/\d{4}/);
  });

  it('dispara onRestore al hacer clic en Restaurar', () => {
    const onRestoreMock = vi.fn();
    render(
      <AdminTrashTable
        autos={sampleTrashCars}
        onRestore={onRestoreMock}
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
      />
    );

    const emptyButtons = screen.getAllByRole('button', { name: /vaciar/i });
    expect(emptyButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(emptyButtons[0]);
    expect(onEmptyMock).toHaveBeenCalledTimes(1);
  });

  it('omite el acceso redundante a publicados al listar vehículos', () => {
    render(<AdminTrashTable autos={sampleTrashCars} />);
    expect(screen.queryByRole('button', { name: /volver a autos publicados/i })).toBeNull();
  });

  it('omite la leyenda general de retención y el contador de autos borrados', () => {
    render(<AdminTrashTable autos={sampleTrashCars} />);

    expect(screen.queryByText('Se eliminan a los 30 días.')).toBeNull();
    expect(screen.getAllByText(/días? restantes|d restantes/).length).toBeGreaterThan(0);

    // No debe tener los textos largos explicativos anteriores
    expect(screen.queryByText(/antes de su purga definitiva/i)).toBeNull();
    expect(screen.queryByText(/antes de purgarse definitivamente/i)).toBeNull();

    // No debe mostrar el badge de cantidad de autos borrados
    expect(screen.queryByText(/3 autos/i)).toBeNull();
  });

  it('muestra la fecha compacta en móvil y la fecha completa en desktop', () => {
    render(<AdminTrashTable autos={sampleTrashCars} />);

    // En móvil debe mostrar la fecha compacta "Eliminado: 21/09"
    expect(screen.getByText('Eliminado: 21/09')).toBeDefined();

    // En desktop debe mostrar la fecha completa "21/09/2026"
    expect(screen.getByText('Eliminado: 21/09/2026')).toBeDefined();
  });

  it('usa miniaturas compactas y object-cover en las tarjetas móviles y de escritorio', () => {
    const { container } = render(<AdminTrashTable autos={sampleTrashCars} />);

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

  it('despliega los filtros de fechas y vuelve a ocultarlos', () => {
    const onSortChange = vi.fn();
    render(<AdminTrashTable autos={sampleTrashCars} onSortChange={onSortChange} />);
    expect(screen.queryByRole('group', { name: 'Ordenar papelera' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar filtros' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ordenar papelera: Última actualización' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Fecha de carga Más antiguos primero' }));
    expect(onSortChange).toHaveBeenCalledWith('created_asc');
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar filtros' }));
    expect(screen.queryByRole('group', { name: 'Ordenar papelera' })).toBeNull();
  });

  it('muestra un mensaje de búsqueda cuando no hay resultados en la papelera', () => {
    render(
      <AdminTrashTable
        autos={[]}
        searchValue="Corolla"
      />
    );
    expect(screen.getByText('No encontramos autos en la papelera')).toBeDefined();
    expect(screen.getByText('Probá con otra marca, modelo o año.')).toBeDefined();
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

    const searchInput = screen.getByRole<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('textbox', { name: /buscar autos/i });
    expect(searchInput).toBeDefined();
    expect(searchInput.value).toBe('Golf');

    fireEvent.change(searchInput, { target: { value: 'Toyota' } });
    fireEvent.submit(requireTestValue(searchInput.closest('form'), "searchInput.closest('form')"));
    expect(onSearchMock).toHaveBeenCalledWith('Toyota');
  });
});
