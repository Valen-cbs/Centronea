/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import VehicleTypeFilters from '../../src/components/VehicleTypeFilters.jsx';

it('permite elegir una categoría y volver a todos sin agregar una quinta tarjeta', () => {
  const onChange = vi.fn();
  const { rerender } = render(<VehicleTypeFilters value="" onChange={onChange} />);
  expect(screen.getAllByRole('button')).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'Mostrar Motos' }));
  expect(onChange).toHaveBeenCalledWith('moto');

  rerender(<VehicleTypeFilters value="moto" onChange={onChange} />);
  const selected = screen.getByRole('button', { name: 'Mostrar todos los vehículos; quitar filtro Motos' });
  expect(selected.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(selected);
  expect(onChange).toHaveBeenLastCalledWith('');
});
