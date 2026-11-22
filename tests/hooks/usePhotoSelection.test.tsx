/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { usePhotoSelection, type GalleryPhoto } from '../../src/hooks/usePhotoSelection.js';

it('distingue las fotos nuevas y existentes y descarta las que ya no están al confirmar', () => {
  const existing = { id: 'same-id', url: 'https://photos.example/original.jpg', history: [] };
  const file = Object.assign(new File(['photo'], 'new.jpg'), { preview: 'blob:preview' });
  const gallery: GalleryPhoto[] = [
    { id: existing.id, url: existing.url, photo: existing, isNew: false },
    { id: existing.id, url: file.preview, photo: file, isNew: true },
  ];
  const onReset = vi.fn();
  const onRemoveNewFile = vi.fn();
  const onRemoveExistingPhoto = vi.fn();
  const view = renderHook(({ gallery }) => usePhotoSelection({
    gallery, onReset, onRemoveNewFile, onRemoveExistingPhoto, disabled: false,
  }), { initialProps: { gallery } });

  act(() => view.result.current.toggleSelection(existing.id, false));
  expect(view.result.current.markedPhotos).toEqual([gallery[0]]);
  act(() => view.result.current.toggleAll());
  expect(view.result.current.markedPhotos).toEqual(gallery);
  act(() => view.result.current.requestMarkedRemoval());
  view.rerender({ gallery: [gallery[1]] });
  act(() => view.result.current.confirmRemoval());

  expect(onRemoveExistingPhoto).not.toHaveBeenCalled();
  expect(onRemoveNewFile).toHaveBeenCalledExactlyOnceWith(file.preview);
  expect(onReset).toHaveBeenCalledOnce();
  expect(view.result.current.selectionMode).toBe(false);
  expect(view.result.current.pendingRemoval).toBeNull();
});
