/** @vitest-environment happy-dom */
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ImageManager from '../../src/components/admin/ImageManager.jsx';
import { useCarPhotosState } from '../../src/hooks/useCarPhotosState.js';

const editor = vi.hoisted(() => ({ load: vi.fn(), render: vi.fn() }));
vi.mock('../../src/lib/photoEditor.js', async importOriginal => ({
  ...await importOriginal(), loadPhotoPreview: editor.load, loadEditableImage: editor.load, renderPhotoEdit: editor.render,
}));

const originals = ['https://photos.example/cover.webp', 'https://photos.example/interior.webp'];
function FormPhotos({ disabled = false, onSubmit = () => {} }) {
  const photos = useCarPhotosState(originals);
  return <form onSubmit={event => { event.preventDefault(); onSubmit(); }}><ImageManager
    {...photos} onFilesSelected={photos.handleFilesSelected} onRemoveNewFile={photos.handleRemoveNewFile}
    onRemoveExistingPhoto={photos.handleRemoveExistingPhoto} onReorderExistingPhotos={photos.handleReorderExistingPhotos}
    onReorderNewFiles={photos.handleReorderNewFiles} onEditPhoto={photos.handleEditPhoto}
    onRestorePhoto={photos.handleRestorePhoto} disabled={disabled} /></form>;
}

beforeEach(() => {
  editor.load.mockImplementation(async src => ({ src, naturalWidth: 1600, naturalHeight: 1200 }));
  editor.render.mockImplementation(async () => new File(['crop'], 'crop.webp', { type: 'image/webp' }));
  vi.spyOn(URL, 'createObjectURL').mockImplementation(file => {
    if (!(file instanceof File)) throw new Error('La vista previa debe recibir un archivo');
    return `blob:preview-${file.name}`;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

it('keeps only move and delete under thumbnails, opens the existing viewer and crops the selected photo', async () => {
  const onSubmit = vi.fn();
  const { container } = render(<FormPhotos onSubmit={onSubmit} />);
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const thumbs = [...container.querySelectorAll('figure')];
  for (const figure of thumbs) {
    expect(within(figure).queryByRole('button', { name: 'Recortar imagen' })).toBeNull();
    const caption = figure.querySelector('figcaption');
    if (!caption) throw new Error('La miniatura debe tener controles');
    expect(within(caption).getAllByRole('button')).toHaveLength(2);
  }
  const trigger = screen.getByRole('button', { name: 'Ampliar foto 2' });
  trigger.focus();
  fireEvent.click(trigger);
  await screen.findByRole('dialog', { name: 'Galería de Fotos del vehículo' });
  expect(screen.getByText('2 de 2')).toBeDefined();
  expect(screen.getByAltText('Fotos del vehículo').getAttribute('src')).toBe(originals[1]);
  expect(editor.load).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Recortar imagen' }));
  await screen.findByAltText('Imagen para recortar');
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(editor.load).toHaveBeenCalledWith(originals[1]);
  fireEvent.click(screen.getByRole('button', { name: '1:1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
  await screen.findByRole('dialog', { name: 'Galería de Fotos del vehículo' });
  expect(screen.getByText('2 de 2')).toBeDefined();
  expect(screen.getByAltText('Fotos del vehículo').getAttribute('src')).toBe('blob:preview-crop.webp');
  expect(within(thumbs[0]).getByRole('img').getAttribute('src')).toBe(originals[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar galería' }));
  await waitFor(() => expect(document.activeElement).toBe(trigger));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(scroll).not.toHaveBeenCalled();
  expect(document.body.style.overflow).not.toBe('hidden');
});

it('cancels back to the same viewer, restores its history and handles Escape one screen at a time', async () => {
  render(<FormPhotos />);
  fireEvent.click(screen.getByRole('button', { name: 'Ampliar foto 1' }));
  await screen.findByRole('dialog');
  fireEvent.click(screen.getByRole('button', { name: 'Recortar imagen' }));
  await screen.findByAltText('Imagen para recortar');
  fireEvent.click(screen.getByRole('button', { name: '1:1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  await screen.findByRole('dialog', { name: 'Galería de Fotos del vehículo' });
  expect(screen.getByAltText('Fotos del vehículo').getAttribute('src')).toBe(originals[0]);
  expect(editor.render).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Recortar imagen' }));
  await screen.findByAltText('Imagen para recortar');
  fireEvent.click(screen.getByRole('button', { name: '1:1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
  await screen.findByRole('dialog', { name: 'Galería de Fotos del vehículo' });
  fireEvent.click(screen.getByRole('button', { name: 'Recortar imagen' }));
  await screen.findByAltText('Imagen para recortar');
  fireEvent.click(screen.getByRole('button', { name: 'Restaurar versión anterior' }));
  await screen.findByRole('dialog', { name: 'Galería de Fotos del vehículo' });
  expect(screen.getByAltText('Fotos del vehículo').getAttribute('src')).toBe(originals[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Recortar imagen' }));
  await screen.findByAltText('Imagen para recortar');
  fireEvent.keyDown(document, { key: 'Escape' });
  await screen.findByRole('dialog', { name: 'Galería de Fotos del vehículo' });
  expect(document.body.style.overflow).toBe('hidden');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.body.style.overflow).not.toBe('hidden');
});

it('navigates from existing to newly added photos and applies a crop to the matching new file', async () => {
  const { container } = render(<FormPhotos />);
  const file = new File(['original'], 'new.jpg', { type: 'image/jpeg' });
  const input = container.querySelector('input[type="file"]');
  if (!input) throw new Error('Falta el selector de fotos');
  fireEvent.change(input, { target: { files: [file] } });
  fireEvent.click(screen.getByRole('button', { name: 'Ampliar foto 2' }));
  await screen.findByRole('dialog');
  fireEvent.click(screen.getByRole('button', { name: 'Imagen siguiente' }));
  expect(screen.getByText('3 de 3')).toBeDefined();
  expect(screen.getByAltText('Fotos del vehículo').getAttribute('src')).toBe('blob:preview-new.jpg');
  fireEvent.click(screen.getByRole('button', { name: 'Recortar imagen' }));
  await screen.findByAltText('Imagen para recortar');
  fireEvent.click(screen.getByRole('button', { name: '1:1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
  await screen.findByRole('dialog', { name: 'Galería de Fotos del vehículo' });
  expect(screen.getByText('3 de 3')).toBeDefined();
  expect(screen.getByAltText('Foto nueva').getAttribute('src')).toBe('blob:preview-crop.webp');
  expect(screen.getAllByAltText('Foto existente').map(img => img.getAttribute('src'))).toEqual(originals);
});

it('does not open, remove or drag photos while the form is saving', () => {
  render(<FormPhotos disabled />);
  fireEvent.click(screen.getByRole('button', { name: 'Ampliar foto 1' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Eliminar' })[0]);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getAllByAltText('Foto existente')).toHaveLength(2);
  expect(screen.getAllByRole('button', { name: /Mover foto/ })[0].getAttribute('aria-disabled')).toBe('true');
});
