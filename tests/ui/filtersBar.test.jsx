/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FiltersBar from '../../src/components/FiltersBar.jsx';

it('ofrece solo estado y precio en el catálogo público', () => {
  const onEstadoChange = vi.fn();
  const onSortChange = vi.fn();
  const onResetFilters = vi.fn();
  const { rerender } = render(
    <FiltersBar
      filters={{ query: '', estado: 'Todos', sortBy: 'price_desc' }}
      onEstadoChange={onEstadoChange}
      onSortChange={onSortChange}
      onResetFilters={onResetFilters}
      total={12}
      hasActiveFilters={false}
    />,
  );

  const estado = screen.getByRole('group', { name: 'Estado' });
  const precio = screen.getByRole('group', { name: 'Ordenar por precio' });
  expect([...estado.querySelectorAll('button')].map((option) => option.textContent)).toEqual(['Todos', '0km', 'Usados']);
  expect(screen.getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('true');
  expect([...precio.querySelectorAll('button')].map((option) => option.getAttribute('aria-label'))).toEqual(['Mayor precio', 'Menor precio']);
  expect(screen.getByRole('button', { name: 'Mayor precio' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.getByRole('button', { name: 'Restablecer filtros' }).disabled).toBe(true);

  fireEvent.click(screen.getByRole('button', { name: '0km' }));
  fireEvent.click(screen.getByRole('button', { name: 'Menor precio' }));
  expect(onEstadoChange).toHaveBeenCalledWith('Nuevo');
  expect(onSortChange).toHaveBeenCalledWith('price_asc');

  rerender(
    <FiltersBar
      filters={{ query: '', estado: 'Nuevo', sortBy: 'price_asc' }}
      onEstadoChange={onEstadoChange}
      onSortChange={onSortChange}
      onResetFilters={onResetFilters}
      total={12}
      hasActiveFilters
    />,
  );
  expect(screen.getByRole('button', { name: '0km' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('button', { name: 'Menor precio' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('button', { name: 'Mayor precio' }).getAttribute('aria-pressed')).toBe('false');
  const reset = screen.getByRole('button', { name: 'Restablecer filtros' });
  expect(reset.disabled).toBe(false);
  fireEvent.click(reset);
  expect(onResetFilters).toHaveBeenCalledOnce();
});
