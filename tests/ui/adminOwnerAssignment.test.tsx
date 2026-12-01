/** @vitest-environment happy-dom */
import type { AdminWorkEntry } from '../../src/services/adminCommands.js';
import { requireTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
const mocks = vi.hoisted(() => ({ fetch: vi.fn(), peek: vi.fn(), assign: vi.fn(), entries: [] as AdminWorkEntry[], listeners: new Set<() => void>() }));
vi.mock('../../src/services/carService.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/services/carService.js')>(), fetchUnassignedCars: mocks.fetch, getCachedUnassignedCars: mocks.peek, assignCarOwner: mocks.assign }));
vi.mock('../../src/services/adminWork.js', () => ({
  adminWork: {
    snapshot: () => mocks.entries,
    subscribe(listener: () => void) {
      mocks.listeners.add(listener);
      return () => mocks.listeners.delete(listener);
    },
    async enqueue(command: AdminWorkEntry['command']) {
      if (command.kind !== 'assign-owner') throw new Error('Comando inesperado.');
      await mocks.assign(command.id, command.owner, command.entity);
      const id = String(command.id);
      mocks.entries = [...mocks.entries, { id, command, status: 'pending', createdAt: Date.now() }];
      mocks.listeners.forEach(listener => listener());
      return id;
    },
  },
}));
import AdminOwnersChart from '../../src/components/admin/AdminOwnersChart.jsx';

const first = { id: 'one', marca: 'Toyota', modelo: 'Corolla', anio: 2023, cover: 'https://photos.example/autos/uploads/foto-00000000-0000-4000-8000-000000000001-full.webp' };
const second = { id: 'two', marca: 'Ford', modelo: 'Focus', anio: 2021, deleted_at: '2026-11-01' };
const open = async () => {
  fireEvent.click(screen.getByRole('button', { name: /Asignar propietarios/ }));
  return screen.findByRole('radio', { name: 'Miguel' });
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.entries = [];
  mocks.peek.mockReturnValue(null);
  mocks.fetch.mockResolvedValue([first, second]);
  mocks.assign.mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('muestra el primer vehículo en el primer render al abrir con caché', () => {
  mocks.peek.mockReturnValue([first, second]);
  render(<AdminOwnersChart owners={{ 'Sin asignar': 2 }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Asignar propietarios' }));
  expect(screen.getByRole('heading', { name: 'Toyota Corolla' })).toBeDefined();
  expect(screen.queryByText('Cargando vehículos…')).toBeNull();
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it('reintenta la miniatura de portada sin refrescar el inventario ni perder la selección', async () => {
  render(<AdminOwnersChart owners={{ 'Sin asignar': 2 }} />);
  fireEvent.click(await open());
  const cover = screen.getByRole('img', { name: 'Toyota Corolla' });
  expect(cover.getAttribute('src')).toBe(first.cover.replace('-full.', '-thumb.'));
  fireEvent.error(cover);
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar foto' }));
  expect(screen.getByRole('img', { name: 'Toyota Corolla' }).getAttribute('src')).toBe(cover.getAttribute('src'));
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Miguel' }).checked).toBe(true);
  expect(mocks.fetch).toHaveBeenCalledOnce();
});

it('oculta el acceso cuando no hay vehículos sin asignar', () => {
  const { rerender } = render(<AdminOwnersChart owners={{ 'Sin asignar': 0 }} />);
  expect(screen.queryByRole('button', { name: /Asignar propietarios/ })).toBeNull();
  rerender(<AdminOwnersChart owners={{ 'Sin asignar': 65 }} />);
  expect(screen.getByRole('button', { name: 'Asignar propietarios' })).toBeDefined();
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it('guarda un auto a la vez, pide el nombre de otra entidad y termina con la cola vacía', async () => {
  render(<AdminOwnersChart owners={{ 'Sin asignar': 2 }} />);
  const firstOwner = await open();
  expect(screen.queryByText('Elegí un dueño, guardá y continuá con el siguiente auto.')).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(firstOwner));
  expect(screen.getByText('Toyota Corolla')).toBeDefined();
  expect(screen.queryByText('Ford Focus')).toBeNull();
  expect(screen.getByRole<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button', { name: 'Guardar y siguiente' }).disabled).toBe(true);
  fireEvent.click(firstOwner);
  expect(mocks.assign).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar y siguiente' }));
  await screen.findByText('Ford Focus');
  expect(mocks.assign).toHaveBeenCalledExactlyOnceWith('one', 'Miguel', '');
  expect(screen.queryByText('Toyota Corolla')).toBeNull();
  expect(screen.getByText(/Papelera/)).toBeDefined();
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Miguel' }).checked).toBe(false);
  fireEvent.click(screen.getByRole('radio', { name: 'Otra entidad' }));
  const entity = screen.getByLabelText('¿Cómo se llama la entidad?');
  expect(document.activeElement).toBe(entity);
  fireEvent.change(entity, { target: { value: '   ' } });
  expect(screen.getByRole<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button', { name: 'Guardar y finalizar' }).disabled).toBe(true);
  fireEvent.change(entity, { target: { value: 'Agencia Sur' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar y finalizar' }));
  await screen.findByText('Todos los vehículos tienen propietario');
  expect(mocks.assign).toHaveBeenLastCalledWith('two', 'Otra entidad', 'Agencia Sur');
  expect(screen.getByText('2 vehículos asignados en esta sesión.')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Finalizar' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('bloquea envíos dobles y cierre mientras guarda; conserva la selección al fallar', async () => {
  const { promise, reject: rejectSave } = Promise.withResolvers<void>();
  mocks.assign.mockReturnValueOnce(promise);
  render(<AdminOwnersChart owners={{ 'Sin asignar': 2 }} />);
  fireEvent.click(await open());
  const save = screen.getByRole('button', { name: 'Guardar y siguiente' });
  fireEvent.click(save);
  fireEvent.submit(requireTestValue(save.closest('form'), "save.closest('form')"));
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.getByRole<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button', { name: 'Cerrar asignación' }).disabled).toBe(true);
  expect(screen.getByRole('dialog')).toBeDefined();
  expect(mocks.assign).toHaveBeenCalledOnce();
  await act(async () => rejectSave(new Error('No se pudo guardar')));
  expect(screen.getByRole('alert').textContent).toBe('No se pudo guardar');
  expect(screen.getByText('Toyota Corolla')).toBeDefined();
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Miguel' }).checked).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Guardar y siguiente' }));
  await screen.findByText('Ford Focus');
});

it('recupera la cola si otro administrador ya asignó o eliminó el auto', async () => {
  mocks.assign.mockRejectedValueOnce(new Error('Este vehículo ya tiene propietario.'));
  render(<AdminOwnersChart owners={{ 'Sin asignar': 2 }} />);
  const owner = await open();
  await waitFor(() => expect(document.activeElement).toBe(owner));
  fireEvent.click(owner);
  const save = screen.getByRole<HTMLButtonElement>('button', { name: 'Guardar y siguiente' });
  await waitFor(() => expect(save.disabled).toBe(false));
  fireEvent.click(save);
  await screen.findByRole('alert');
  mocks.fetch.mockResolvedValueOnce([second]);
  fireEvent.click(screen.getByRole('button', { name: 'Actualizar pendientes' }));
  await screen.findByText('Ford Focus');
  expect(mocks.fetch).toHaveBeenLastCalledWith({ force: true });
  expect(screen.queryByText('Toyota Corolla')).toBeNull();
  expect(screen.getByRole<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button', { name: 'Guardar y finalizar' }).disabled).toBe(true);
});

it('permite reintentar la carga y restaura el foco y el scroll al cerrar', async () => {
  mocks.fetch.mockRejectedValueOnce(new Error('Error de red'));
  render(<AdminOwnersChart owners={{ 'Sin asignar': 2 }} />);
  const opener = screen.getByRole('button', { name: /Asignar propietarios/ });
  opener.focus();
  const originalOverflow = document.body.style.overflow;
  fireEvent.click(opener);
  await screen.findByRole('alert');
  expect(document.body.style.overflow).toBe('hidden');
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await screen.findByText('Toyota Corolla');
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(document.activeElement).toBe(opener);
  expect(document.body.style.overflow).toBe(originalOverflow);
});

it.each([[90, 0], [-90, 0], [0, 90], [0, -90], [55, 55]])('avanza al arrastrar la ficha (%i, %i) y conserva su borrador', async (x, y) => {
  render(<AdminOwnersChart owners={{ 'Sin asignar': 2 }} />);
  await open();
  fireEvent.click(screen.getByRole('radio', { name: 'Otra entidad' }));
  fireEvent.change(screen.getByLabelText('¿Cómo se llama la entidad?'), { target: { value: 'Agencia Sur' } });
  const sheet = requireTestValue(screen.getByRole('heading', { name: 'Toyota Corolla' }).closest('[data-swipable]'), 'vehicle sheet');
  fireEvent.pointerDown(sheet, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
  fireEvent.pointerMove(sheet, { pointerId: 1, clientX: 100 + x, clientY: 100 + y });
  fireEvent.pointerUp(sheet, { pointerId: 1, clientX: 100 + x, clientY: 100 + y });
  await screen.findByRole('heading', { name: 'Ford Focus' });
  expect(screen.getByText('2 pendientes')).toBeDefined();
  expect(mocks.assign).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente auto' }));
  expect(screen.getByRole('heading', { name: 'Toyota Corolla' })).toBeDefined();
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Otra entidad' }).checked).toBe(true);
  expect(screen.getByLabelText<HTMLInputElement>('¿Cómo se llama la entidad?').value).toBe('Agencia Sur');
});

it('vuelve a su posición ante un arrastre corto o cancelado', async () => {
  render(<AdminOwnersChart owners={{ 'Sin asignar': 2 }} />);
  await open();
  const sheet = requireTestValue(screen.getByRole('heading', { name: 'Toyota Corolla' }).closest<HTMLElement>('[data-swipable]'), 'vehicle sheet');
  fireEvent.pointerDown(sheet, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
  fireEvent.pointerMove(sheet, { pointerId: 1, clientX: 130, clientY: 100 });
  expect(sheet.style.getPropertyValue('--card-x')).toBe('30px');
  fireEvent.pointerUp(sheet, { pointerId: 1, clientX: 130, clientY: 100 });
  expect(sheet.style.getPropertyValue('--card-x')).toBe('');
  fireEvent.pointerDown(sheet, { pointerId: 2, clientX: 100, clientY: 100, button: 0 });
  fireEvent.pointerMove(sheet, { pointerId: 2, clientX: 200, clientY: 100 });
  fireEvent.pointerCancel(sheet, { pointerId: 2, clientX: 200, clientY: 100 });
  expect(sheet.style.getPropertyValue('--card-x')).toBe('');
  expect(screen.getByRole('heading', { name: 'Toyota Corolla' })).toBeDefined();
});

it('avanza hacia la izquierda y retrocede hacia la derecha entre tres pendientes', async () => {
  mocks.fetch.mockResolvedValue([first, second, { ...first, id: 'three', modelo: 'Hilux' }]);
  render(<AdminOwnersChart owners={{ 'Sin asignar': 3 }} />);
  fireEvent.click(await open());
  const swipe = async (name: string, x: number) => {
    const sheet = requireTestValue(screen.getByRole('heading', { name }).closest<HTMLElement>('[data-swipable]'), 'vehicle sheet');
    const animation = Promise.withResolvers<void>();
    const animate = vi.spyOn(sheet, 'animate').mockReturnValue({ finished: animation.promise, cancel: vi.fn() } as unknown as Animation);
    fireEvent.pointerDown(sheet, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    fireEvent.pointerMove(sheet, { pointerId: 1, clientX: x, clientY: 100 });
    fireEvent.pointerUp(sheet, { pointerId: 1, clientX: x, clientY: 100 });
    expect(animate).toHaveBeenCalledOnce();
    expect(sheet.dataset.swipable).toBe('false');
    await act(async () => animation.resolve());
    animate.mockRestore();
  };
  await swipe('Toyota Corolla', 10);
  expect(screen.getByRole('heading', { name: 'Ford Focus' })).toBeDefined();
  await swipe('Ford Focus', 190);
  expect(screen.getByRole('heading', { name: 'Toyota Corolla' })).toBeDefined();
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Miguel' }).checked).toBe(true);
  await swipe('Toyota Corolla', 190);
  expect(screen.getByRole('heading', { name: 'Toyota Hilux' })).toBeDefined();
  expect(mocks.assign).not.toHaveBeenCalled();
});
