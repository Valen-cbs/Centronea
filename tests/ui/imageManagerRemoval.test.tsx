/** @vitest-environment happy-dom */
import { requireTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import ImageManager from '../../src/components/admin/ImageManager.jsx';
import { useCarPhotosState } from '../../src/hooks/useCarPhotosState.js';

const urls = ['https://photos.example/cover.webp', 'https://photos.example/side.webp', 'https://photos.example/back.webp'];
function PhotosForm({ disabled = false, onSubmit = () => {} }) {
  const photos = useCarPhotosState(urls);
  return <form onSubmit={event => { event.preventDefault(); onSubmit(); }}>
    <output aria-label="Fotos retiradas">{photos.removedPhotos.length}</output>
    <ImageManager {...photos} onFilesSelected={photos.handleFilesSelected}
      onRemoveNewFile={photos.handleRemoveNewFile} onRemoveExistingPhoto={photos.handleRemoveExistingPhoto}
      onReorderExistingPhotos={photos.handleReorderExistingPhotos} onReorderNewFiles={photos.handleReorderNewFiles}
      onEditPhoto={photos.handleEditPhoto} onRestorePhoto={photos.handleRestorePhoto} disabled={disabled} />
  </form>;
}

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockImplementation(file => `blob:${file instanceof File ? file.name : 'preview'}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
const hold = (target: HTMLElement) => {
  fireEvent.pointerDown(target, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 100, clientY: 100 });
  act(() => vi.advanceTimersByTime(500));
  fireEvent.pointerUp(target, { pointerId: 1, pointerType: 'touch' });
  fireEvent.click(target);
};

it('requires confirmation for a single deletion, cancels safely and never submits the form', () => {
  const submit = vi.fn();
  render(<PhotosForm onSubmit={submit} />);
  const remove = screen.getAllByRole('button', { name: 'Eliminar' })[0];
  remove.focus();
  fireEvent.click(remove);
  let dialog = screen.getByRole('dialog', { name: '¿Eliminar esta foto?' });
  expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancelar' }));
  expect(screen.getAllByAltText('Foto existente')).toHaveLength(3);
  expect(screen.getByLabelText('Fotos retiradas').textContent).toBe('0');
  expect(dialog.textContent).toContain('al guardar el vehículo');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
  expect(document.activeElement).toBe(remove);
  expect(screen.getAllByAltText('Foto existente')).toHaveLength(3);
  fireEvent.click(remove);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(remove);
  dialog = screen.getByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
  expect(screen.getAllByAltText('Foto existente').map(image => image.getAttribute('src'))).toEqual(urls.slice(1));
  expect(screen.getByLabelText('Fotos retiradas').textContent).toBe('1');
  expect(screen.getByText('Portada')).toBeDefined();
  expect(submit).not.toHaveBeenCalled();
  expect(document.body.style.overflow).not.toBe('hidden');
});

it('enters selection after holding a photo and suppresses the resulting preview click', () => {
  vi.useFakeTimers();
  render(<PhotosForm />);
  const first = screen.getByRole('button', { name: 'Ampliar foto 1' });
  fireEvent.pointerDown(first, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 100, clientY: 100 });
  act(() => vi.advanceTimersByTime(499));
  expect(screen.queryByText('1 seleccionada')).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  fireEvent.pointerUp(first, { pointerId: 1, pointerType: 'touch' });
  fireEvent.click(first);
  expect(screen.getByText('1 seleccionada')).toBeDefined();
  expect(screen.getByRole('button', { name: 'Seleccionar foto 1' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Seleccionar foto 3' }));
  expect(screen.getByText('2 seleccionadas')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Eliminar fotos seleccionadas' }));
  expect(screen.getAllByAltText('Foto existente')).toHaveLength(3);
  const dialog = screen.getByRole('dialog', { name: '¿Eliminar 2 fotos?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
  expect(screen.getAllByAltText('Foto existente').map(image => image.getAttribute('src'))).toEqual([urls[1]]);
  expect(screen.getByLabelText('Fotos retiradas').textContent).toBe('2');
  expect(screen.getByRole('button', { name: 'Seleccionar' })).toBeDefined();
});

it.each(['move', 'cancel', 'leave'])('cancels a long press on %s without selecting or opening a photo', reason => {
  vi.useFakeTimers();
  render(<PhotosForm />);
  const first = screen.getByRole('button', { name: 'Ampliar foto 1' });
  fireEvent.pointerDown(first, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 100, clientY: 100 });
  if (reason === 'move') fireEvent.pointerMove(first, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 125 });
  else if (reason === 'cancel') fireEvent.pointerCancel(first, { pointerId: 1, pointerType: 'touch' });
  else fireEvent.pointerLeave(first, { pointerId: 1, pointerType: 'touch' });
  act(() => vi.advanceTimersByTime(600));
  expect(screen.queryByRole('button', { name: 'Eliminar fotos seleccionadas' })).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(first.classList.contains('touch-pan-y')).toBe(true);
});

it('can select all, deselect, cancel confirmation and leave selection with Escape without deleting', () => {
  render(<PhotosForm />);
  fireEvent.click(screen.getByRole('button', { name: 'Seleccionar' }));
  expect(screen.getByRole<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button', { name: 'Eliminar fotos seleccionadas' }).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Seleccionar todas las fotos' }));
  expect(screen.getByText('3 seleccionadas')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Deseleccionar todas las fotos' }));
  expect(screen.getByText('0 seleccionadas')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Seleccionar todas las fotos' }));
  fireEvent.click(screen.getByRole('button', { name: 'Eliminar fotos seleccionadas' }));
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('3 seleccionadas')).toBeDefined();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.getByRole('button', { name: 'Seleccionar' })).toBeDefined();
  expect(screen.getAllByAltText('Foto existente')).toHaveLength(3);
  expect(screen.getByLabelText('Fotos retiradas').textContent).toBe('0');
});

it('deletes selected existing and new photos together and releases only the removed temporary file', () => {
  vi.useFakeTimers();
  const { container } = render(<PhotosForm />);
  fireEvent.change(requireTestValue(container.querySelector('input[type=file]'), "container.querySelector('input[type=file]')"), { target: { files: [
    new File(['one'], 'one.jpg', { type: 'image/jpeg' }), new File(['two'], 'two.jpg', { type: 'image/jpeg' }),
  ] } });
  hold(screen.getByRole('button', { name: 'Ampliar foto 4' }));
  fireEvent.click(screen.getByRole('button', { name: 'Seleccionar foto 2' }));
  fireEvent.click(screen.getByRole('button', { name: 'Eliminar fotos seleccionadas' }));
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Eliminar' }));
  expect(screen.getAllByAltText('Foto existente').map(image => image.getAttribute('src'))).toEqual([urls[0], urls[2]]);
  expect(screen.getAllByAltText('Foto nueva').map(image => image.getAttribute('src'))).toEqual(['blob:two.jpg']);
  expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:one.jpg');
  expect(screen.getByLabelText('Fotos retiradas').textContent).toBe('1');
});

it('cannot select or confirm removal when saving starts', () => {
  vi.useFakeTimers();
  const { rerender } = render(<PhotosForm />);
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Ampliar foto 1' }), { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 100, clientY: 100 });
  rerender(<PhotosForm disabled />);
  act(() => vi.advanceTimersByTime(600));
  expect(screen.queryByRole('button', { name: 'Eliminar fotos seleccionadas' })).toBeNull();
  expect(screen.getAllByAltText('Foto existente')).toHaveLength(3);
  rerender(<PhotosForm />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Eliminar' })[0]);
  rerender(<PhotosForm disabled />);
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByRole<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button', { name: 'Eliminar' }).disabled).toBe(true);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
  expect(screen.getAllByAltText('Foto existente')).toHaveLength(3);
});
