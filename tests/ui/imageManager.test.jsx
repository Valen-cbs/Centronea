/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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
    const deleteBtn = firstFigure.querySelector('button');
    expect(deleteBtn).toBeTruthy();
    fireEvent.click(deleteBtn);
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
      screen.getByText(/Arrastra imágenes aquí o haz clic para seleccionarlas/i)
    ).toBeDefined();
  });
});
