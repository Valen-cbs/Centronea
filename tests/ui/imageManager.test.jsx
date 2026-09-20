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

  it('renders existing photos with touch-none handles and delete buttons', () => {
    const onRemoveMock = vi.fn();
    render(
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
    const moveButtons = screen.getAllByLabelText('Reordenar foto');
    expect(moveButtons.length).toBe(2);
    expect(moveButtons[0].className).toContain('touch-none');

    const deleteButtons = screen.getAllByRole('button', { name: /Eliminar/i });
    expect(deleteButtons.length).toBe(2);
    fireEvent.click(deleteButtons[0]);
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
