/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import ImageManager from '../../src/components/admin/ImageManager.jsx';

describe('ImageManager UI & Dnd Performance Invariants', () => {
  const existingPhotos = [
    { id: 'photo-1', url: 'https://r2.centronea.com/autos/photo1.webp' },
    { id: 'photo-2', url: 'https://r2.centronea.com/autos/photo2.webp' },
  ];

  it('renders existing photos with drag-enabled figures and delete buttons', () => {
    const onRemoveMock = vi.fn();
    const { container } = render(
      <ImageManager
        newFiles={[]}
        onFilesSelected={vi.fn()}
        onRemoveNewFile={vi.fn()}
        existingPhotos={existingPhotos}
        onRemoveExistingPhoto={onRemoveMock}
        onReorderExistingPhotos={vi.fn()}
      />
    );

    expect(screen.getByText('2 cargadas')).toBeDefined();

    // Verifica que se renderizan las 2 imágenes de fotos existentes
    const photos = screen.getAllByAltText('Foto existente');
    expect(photos.length).toBe(2);

    // Encuentra el botón de eliminar dentro de la primera figura del sortable
    // (evita portales del DragOverlay que pueden generar copias)
    const firstFigure = container.querySelector('figure');
    expect(firstFigure).toBeTruthy();
    const photoGrid = firstFigure.parentElement;
    expect(photoGrid.className).toContain('xl:grid-cols-5');
    expect(photoGrid.className).toContain('min-[1920px]:grid-cols-6');

    const deleteBtn = within(firstFigure).getByRole('button', { name: 'Eliminar' });
    expect(deleteBtn).toBeTruthy();
    fireEvent.click(deleteBtn);
    expect(onRemoveMock).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog', { name: '¿Eliminar esta foto?' })).getByRole('button', { name: 'Eliminar' }));
    expect(onRemoveMock).toHaveBeenCalledWith(existingPhotos[0]);
  });

  it('renders dropzone upload area', () => {
    render(
      <ImageManager
        newFiles={[]}
        onFilesSelected={vi.fn()}
        onRemoveNewFile={vi.fn()}
        existingPhotos={[]}
        onRemoveExistingPhoto={vi.fn()}
        onReorderExistingPhotos={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Subir imágenes/i)
    ).toBeDefined();
  });

  it('renders newly uploaded files in sortable grid with cover badge and delete capability', () => {
    const onRemoveNewMock = vi.fn();
    const newFiles = [
      { id: 'new-1', name: 'front.jpg', size: 1024 * 500, preview: 'blob:http://localhost/front.jpg' },
      { id: 'new-2', name: 'interior.jpg', size: 1024 * 1024 * 2, preview: 'blob:http://localhost/interior.jpg' },
    ];

    const { container } = render(
      <ImageManager
        newFiles={newFiles}
        onFilesSelected={vi.fn()}
        onRemoveNewFile={onRemoveNewMock}
        onReorderNewFiles={vi.fn()}
        existingPhotos={[]}
        onRemoveExistingPhoto={vi.fn()}
        onReorderExistingPhotos={vi.fn()}
      />
    );

    expect(screen.getByText('2 pendientes')).toBeDefined();

    // Como no hay fotos existentes, la primera foto nueva tiene el badge de 'Portada'
    expect(screen.getByText('Portada')).toBeDefined();
    expect(screen.getByText('Nueva')).toBeDefined();

    const photos = screen.getAllByAltText('Foto nueva');
    expect(photos.length).toBe(2);

    // Encuentra el botón 'Quitar' del primer archivo
    const firstFigure = container.querySelector('figure');
    expect(firstFigure).toBeTruthy();
    const deleteBtn = within(firstFigure).getByRole('button', { name: 'Quitar' });
    expect(deleteBtn).toBeTruthy();
    fireEvent.click(deleteBtn);
    expect(onRemoveNewMock).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog', { name: '¿Eliminar esta foto?' })).getByRole('button', { name: 'Eliminar' }));
    expect(onRemoveNewMock).toHaveBeenCalledWith('blob:http://localhost/front.jpg');
  });

  it('preserves mobile touch scroll on photo cards while isolating touch-none to the drag handle', () => {
    const { container } = render(
      <ImageManager
        newFiles={[]}
        onFilesSelected={vi.fn()}
        onRemoveNewFile={vi.fn()}
        existingPhotos={existingPhotos}
        onRemoveExistingPhoto={vi.fn()}
        onReorderExistingPhotos={vi.fn()}
      />
    );

    const firstFigure = container.querySelector('figure');
    expect(firstFigure).toBeTruthy();
    // La tarjeta no debe bloquear el scroll táctil general
    expect(firstFigure.classList.contains('touch-none')).toBe(false);

    // El control 'Mover' es el único que debe tener touch-none y actuar como activator
    const moveHandle = screen.getAllByLabelText(/Mover foto/i)[0];
    expect(moveHandle).toBeTruthy();
    expect(moveHandle.classList.contains('touch-none')).toBe(true);
  });

  it('provides accessible dropzone label and decoupled sibling file input', () => {
    const { container } = render(
      <ImageManager
        newFiles={[]}
        onFilesSelected={vi.fn()}
        onRemoveNewFile={vi.fn()}
        existingPhotos={[]}
        onRemoveExistingPhoto={vi.fn()}
        onReorderExistingPhotos={vi.fn()}
      />
    );

    const dropzone = container.querySelector('label[for="car-photos-upload-input"]');
    expect(dropzone).toBeTruthy();
    expect(dropzone.getAttribute('tabindex')).toBe('0');

    const input = container.querySelector('input#car-photos-upload-input');
    expect(input).toBeTruthy();
    expect(input.type).toBe('file');
    expect(input.classList.contains('sr-only')).toBe(true);
    expect(input.accept).toContain('image/jpeg');

    // El input debe ser un elemento hermano independiente, NO un hijo del dropzone
    expect(dropzone.contains(input)).toBe(false);
  });

  it('accepts gallery photos with empty or generic MIME types based on file extension', () => {
    const onFilesSelectedMock = vi.fn();
    const { container } = render(
      <ImageManager
        newFiles={[]}
        onFilesSelected={onFilesSelectedMock}
        onRemoveNewFile={vi.fn()}
        existingPhotos={[]}
        onRemoveExistingPhoto={vi.fn()}
        onReorderExistingPhotos={vi.fn()}
      />
    );

    const input = container.querySelector('input#car-photos-upload-input');
    expect(input).toBeTruthy();

    // Simula archivos de galería móvil (Android / iOS) con MIME vacío o genérico
    const mobileGalleryPhoto1 = new File(['binary'], 'IMG_20261008_123456.jpg', { type: '' });
    const mobileGalleryPhoto2 = new File(['binary'], 'camera_photo.heic', { type: 'application/octet-stream' });
    const nonImageFile = new File(['text'], 'documento.pdf', { type: 'application/pdf' });

    fireEvent.change(input, {
      target: {
        files: [mobileGalleryPhoto1, mobileGalleryPhoto2, nonImageFile],
      },
    });

    expect(onFilesSelectedMock).toHaveBeenCalledTimes(1);
    const selectedFiles = onFilesSelectedMock.mock.calls[0][0];
    expect(selectedFiles).toHaveLength(2);
    expect(selectedFiles[0].name).toBe('IMG_20261008_123456.jpg');
    expect(selectedFiles[1].name).toBe('camera_photo.heic');
  });
});



