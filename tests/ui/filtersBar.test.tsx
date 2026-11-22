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
  expect([...estado.querySelectorAll('button')].map((option) => option.textContent)).toEqual(['Todos', '0km', 'Usados']);
  expect(screen.getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('button', { name: 'Ordenar por precio: Mayor precio' }).getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Restablecer filtros' }).disabled).toBe(true);

  fireEvent.click(screen.getByRole('button', { name: '0km' }));
  fireEvent.click(screen.getByRole('button', { name: 'Ordenar por precio: Mayor precio' }));
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Menor precio' }));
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
  expect(screen.getByRole('button', { name: 'Ordenar por precio: Menor precio' })).toBeDefined();
  expect(screen.queryByRole('menu')).toBeNull();
  const reset = screen.getByRole<HTMLButtonElement>('button', { name: 'Restablecer filtros' });
  expect(reset.disabled).toBe(false);
  fireEvent.click(reset);
  expect(onResetFilters).toHaveBeenCalledOnce();
});

it('cierra con Escape o al tocar afuera y permite recorrer opciones con teclado', () => {
  render(<FiltersBar filters={{ estado: 'Todos', sortBy: 'price_desc' }} />);
  const trigger = screen.getByRole('button', { name: 'Ordenar por precio: Mayor precio' });
  fireEvent.click(trigger);
  const first = screen.getByRole('menuitemradio', { name: 'Mayor precio' });
  first.focus();
  fireEvent.keyDown(first, { key: 'ArrowDown' });
  expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'Menor precio' }));
  fireEvent.keyDown(screen.getByRole('menuitemradio', { name: 'Menor precio' }), { key: 'Escape' });
  expect(screen.queryByRole('menu')).toBeNull();
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole('menu')).toBeNull();
});
