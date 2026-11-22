/** @vitest-environment happy-dom */
import React from 'react';
import { afterEach, assert, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import AdminOwnersChart from '../../src/components/admin/AdminOwnersChart.jsx';
import { normalizeAutoRow } from '../../src/lib/carNormalizer.js';
import AutoForm from '../../src/components/admin/AutoForm.jsx';
import AdminVehicleSummary from '../../src/components/admin/AdminVehicleSummary.jsx';

afterEach(cleanup);

it('permite ingresar a mano la entidad y la envía al guardar', async () => {
  const onSubmit = vi.fn();
  const car = normalizeAutoRow({ id: 'one', marca: 'Toyota', modelo: 'Corolla', anio: 2023, kilometros: 0, precio: 10000, fotos: ['https://example.com/car.webp'] });
  render(<AutoForm currentAuto={car} onSubmit={onSubmit} />);
  fireEvent.click(screen.getByLabelText('Propietario'));
  fireEvent.click(screen.getByRole('option', { name: 'Otra entidad' }));
  const field = screen.getByLabelText<HTMLInputElement>('¿Cómo se llama la entidad?');
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: 'Agencia Sur' } });
  expect(document.activeElement).toBe(field);
  const form = document.getElementById('car-form');
  assert.isNotNull(form);
  fireEvent.submit(form);
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ values: expect.objectContaining({ propietario: 'Otra entidad', propietario_entidad: 'Agencia Sur' }) }));
});

it('permite volver a elegir una entidad con teclado sin perder su nombre ni enviar el formulario', () => {
  const onSubmit = vi.fn();
  render(<AutoForm currentAuto={normalizeAutoRow({ id: 'one', propietario: 'Otra entidad', propietario_entidad: 'Agencia Sur' })} onSubmit={onSubmit} />);
  const field = screen.getByLabelText<HTMLInputElement>('¿Cómo se llama la entidad?');
  expect(field.value).toBe('Agencia Sur');
  expect(document.activeElement).not.toBe(field);
  const owner = screen.getByLabelText('Propietario');
  fireEvent.click(owner);
  fireEvent.click(screen.getByRole('option', { name: 'Miguel' }));
  expect(screen.queryByLabelText('¿Cómo se llama la entidad?')).toBeNull();
  fireEvent.keyDown(owner, { key: 'ArrowDown' });
  fireEvent.keyDown(owner, { key: 'End' });
  fireEvent.keyDown(owner, { key: 'Enter' });
  const restored = screen.getByLabelText<HTMLInputElement>('¿Cómo se llama la entidad?');
  expect(restored.value).toBe('Agencia Sur');
  expect(document.activeElement).toBe(restored);
  expect(onSubmit).not.toHaveBeenCalled();
});

it('muestra el nombre escrito en la etiqueta del vehículo', () => {
  render(<AdminVehicleSummary auto={normalizeAutoRow({ id: 'one', propietario: 'Otra entidad', propietario_entidad: 'Agencia Sur' })} />);
  expect(screen.getByLabelText('Propietario: Otra entidad: Agencia Sur')).toBeDefined();
});

it('agrupa las entidades y muestra las cinco categorías con sus cantidades', () => {
  render(<AdminOwnersChart owners={{ Miguel: 3, Caruso: 2, Ambos: 1, 'Otra entidad': 4, 'Sin asignar': 0 }} />);
  expect(screen.getByRole('img').getAttribute('aria-label')).toContain('10 vehículos');
  const list = screen.getByRole('list');
  expect(within(list).getAllByRole('listitem')).toHaveLength(5);
  expect(within(list).getByText('40%')).toBeDefined();
});

it('maneja un inventario vacío sin porcentajes inválidos', () => {
  render(<AdminOwnersChart owners={{}} />);
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Sin vehículos');
  expect(screen.getAllByText('0%')).toHaveLength(5);
});
