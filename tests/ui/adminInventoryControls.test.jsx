/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AdminInventoryControls from '../../src/components/admin/AdminInventoryControls.jsx';

describe('AdminInventoryControls Component', () => {
  const estadoOptions = [
    { value: 'Todos', label: 'Todos' },
    { value: 'Nuevo', label: '0km' },
    { value: 'Usado', label: 'Usados' },
  ];

  const sortOptions = [
    { value: 'published_desc', label: 'Recientes' },
    { value: 'price_desc', label: 'Mayor precio' },
    { value: 'price_asc', label: 'Menor precio' },
  ];

  it('renderiza el botón de filtros en móvil y conmuta la apertura del panel', () => {
    const { container } = render(
      <AdminInventoryControls
        estado="Todos"
        onEstadoChange={vi.fn()}
        estadoOptions={estadoOptions}
        sortBy="published_desc"
        onSortChange={vi.fn()}
        sortOptions={sortOptions}
      />
    );

    const toggleBtn = screen.getByRole('button', { name: 'Mostrar filtros' });
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');

    const filterFields = container.querySelector('.admin-inventory-filter-fields');
    expect(filterFields.classList.contains('is-open')).toBe(false);

    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute('aria-label')).toBe('Ocultar filtros');
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(filterFields.classList.contains('is-open')).toBe(true);

    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute('aria-label')).toBe('Mostrar filtros');
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(filterFields.classList.contains('is-open')).toBe(false);
  });

  it('muestra el indicador de filtro activo solo cuando estado !== "Todos"', () => {
    const { container, rerender } = render(
      <AdminInventoryControls
        estado="Todos"
        onEstadoChange={vi.fn()}
        estadoOptions={estadoOptions}
        sortBy="published_desc"
        onSortChange={vi.fn()}
        sortOptions={sortOptions}
      />
    );

    expect(container.querySelector('.admin-filter-active')).toBeNull();

    rerender(
      <AdminInventoryControls
        estado="Usado"
        onEstadoChange={vi.fn()}
        estadoOptions={estadoOptions}
        sortBy="published_desc"
        onSortChange={vi.fn()}
        sortOptions={sortOptions}
      />
    );

    const dot = container.querySelector('.admin-filter-active');
    expect(dot).not.toBeNull();
    expect(dot.getAttribute('aria-label')).toBe('Filtro de estado activo');
  });

  it('funciona en modo solo ordenamiento cuando onEstadoChange no está presente', () => {
    const onSortChange = vi.fn();
    const { container } = render(
      <AdminInventoryControls
        sortBy="price_desc"
        onSortChange={onSortChange}
        sortOptions={sortOptions}
      />
    );

    const controlsContainer = container.querySelector('.admin-inventory-controls');
    expect(controlsContainer.classList.contains('admin-inventory-controls-sort-only')).toBe(true);

    expect(screen.queryByRole('combobox', { name: 'Estado del vehículo' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Todos' })).toBeNull();

    const sortSelect = screen.getByRole('combobox', { name: 'Criterio de ordenamiento' });
    expect(sortSelect).toBeDefined();
    expect(sortSelect.value).toBe('price_desc');

    fireEvent.change(sortSelect, { target: { value: 'price_asc' } });
    expect(onSortChange).toHaveBeenCalledWith('price_asc');
  });

  it('dispara onEstadoChange y onSortChange al seleccionar opciones', () => {
    const onEstadoChange = vi.fn();
    const onSortChange = vi.fn();

    render(
      <AdminInventoryControls
        estado="Todos"
        onEstadoChange={onEstadoChange}
        estadoOptions={estadoOptions}
        sortBy="published_desc"
        onSortChange={onSortChange}
        sortOptions={sortOptions}
      />
    );

    // En móvil mediante select
    const estadoSelect = screen.getByRole('combobox', { name: 'Estado del vehículo' });
    fireEvent.change(estadoSelect, { target: { value: 'Nuevo' } });
    expect(onEstadoChange).toHaveBeenCalledWith('Nuevo');

    // En desktop mediante pestañas
    const usadosTab = screen.getByRole('tab', { name: 'Usados' });
    fireEvent.click(usadosTab);
    expect(onEstadoChange).toHaveBeenCalledWith('Usado');

    // Ordenamiento
    const sortSelect = screen.getByRole('combobox', { name: 'Criterio de ordenamiento' });
    fireEvent.change(sortSelect, { target: { value: 'price_desc' } });
    expect(onSortChange).toHaveBeenCalledWith('price_desc');
  });
});
