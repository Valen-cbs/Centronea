/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCarPhotosState, normalizeExistingPhotos } from '../../src/hooks/useCarPhotosState.js';

describe('useCarPhotosState - Gestión Aislada de Fotos y Previews', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn((file) => `blob:http://localhost/${file.name || 'test'}`),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('normalizeExistingPhotos helper', () => {
    it('retorna array vacío ante lista vacía o null', () => {
      expect(normalizeExistingPhotos([])).toEqual([]);
      expect(Reflect.apply(normalizeExistingPhotos, undefined, [null])).toEqual([]);
      expect(normalizeExistingPhotos(undefined)).toEqual([]);
    });

    it('normaliza URLs string a objetos con id único y url', () => {
      const urls = [
        'https://photos.example/foto1.jpg',
        'https://photos.example/foto2.webp',
      ];

      const result = normalizeExistingPhotos(urls);
      expect(result).toHaveLength(2);
      expect(result[0].url).toBe('https://photos.example/foto1.jpg');
      expect(result[0].id).toContain('photo-0-');
      expect(result[1].url).toBe('https://photos.example/foto2.webp');
      expect(result[1].id).toContain('photo-1-');
    });

    it('soporta objetos con propiedad url y descarta entradas vacías', () => {
      const mixed = [
        { url: 'https://photos.example/auto.jpg' },
        null,
        '',
        'https://photos.example/segunda.jpg',
      ];

      const result = normalizeExistingPhotos(mixed);
      expect(result).toHaveLength(2);
      expect(result[0].url).toBe('https://photos.example/auto.jpg');
      expect(result[1].url).toBe('https://photos.example/segunda.jpg');
    });
  });

  describe('useCarPhotosState Hook Lifecycle & Actions', () => {
    const initialUrls = [
      'https://photos.example/foto1.jpg',
      'https://photos.example/foto2.webp',
    ];

    it('edita una portada en su posición y restaura la versión persistida al reabrir', () => {
      const savedAt = '2026-11-15T12:00:00.000Z';
      const original = 'https://photos.example/original.webp';
      const { result, unmount } = renderHook(() => useCarPhotosState(initialUrls, {
        [initialUrls[0]]: [{ url: original, savedAt }],
      }));
      const id = result.current.existingPhotos[0].id;
      const edit = new File(['edit'], 'recorte.webp', { type: 'image/webp' });
      act(() => result.current.handleEditPhoto(id, edit));
      expect(result.current.totalPhotosCount).toBe(2);
      expect(result.current.existingPhotos[0]).toMatchObject({ id, pendingFile: edit,
        history: [{ url: original, savedAt }, { url: initialUrls[0] }] });
      expect(result.current.existingPhotos[1].url).toBe(initialUrls[1]);
      act(() => result.current.handleRestorePhoto(id));
      expect(result.current.existingPhotos[0].url).toBe(initialUrls[0]);
      act(() => result.current.handleRestorePhoto(id));
      expect(result.current.existingPhotos[0]).toMatchObject({ url: original, history: [] });
      expect(result.current.existingPhotos[0].pendingFile).toBeUndefined();
      unmount();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/recorte.webp');
    });

    it('permite dos ediciones y restauraciones de un archivo nuevo sin perder el original', () => {
      const { result } = renderHook(() => useCarPhotosState());
      const original = new File(['original'], 'original.jpg', { type: 'image/jpeg' });
      act(() => result.current.handleFilesSelected([original]));
      const id = result.current.newFiles[0].id;
      if (!id) throw new Error('El archivo nuevo debe tener un identificador');
      const firstEdit = new File(['first'], 'uno.webp', { type: 'image/webp' });
      const secondEdit = new File(['second'], 'dos.webp', { type: 'image/webp' });
      act(() => result.current.handleEditPhoto(id, firstEdit, true));
      act(() => result.current.handleEditPhoto(id, secondEdit, true));
      expect(result.current.newFiles[0].history).toHaveLength(2);
      act(() => result.current.handleRestorePhoto(id, true));
      expect(result.current.newFiles[0].name).toBe('uno.webp');
      act(() => result.current.handleRestorePhoto(id, true));
      expect(result.current.newFiles[0].name).toBe('original.jpg');
      expect(result.current.newFiles[0].history).toEqual([]);
      expect(result.current.newFiles[0].id).toBe(id);
      expect(result.current.totalPhotosCount).toBe(1);
    });

    it('initializes with existing photos and correct count', () => {
      const { result } = renderHook(() => useCarPhotosState(initialUrls));

      expect(result.current.existingPhotos).toHaveLength(2);
      expect(result.current.newFiles).toHaveLength(0);
      expect(result.current.removedPhotos).toHaveLength(0);
      expect(result.current.totalPhotosCount).toBe(2);
    });

    it('handles adding new image files with blob preview URLs', () => {
      const { result } = renderHook(() => useCarPhotosState(initialUrls));

      const fakeFile1 = new File(['content1'], 'camioneta1.jpg', { type: 'image/jpeg' });
      const fakeFile2 = new File(['content2'], 'camioneta2.png', { type: 'image/png' });

      act(() => {
        result.current.handleFilesSelected([fakeFile1, fakeFile2]);
      });

      expect(result.current.newFiles).toHaveLength(2);
      expect(result.current.totalPhotosCount).toBe(4);
      expect(URL.createObjectURL).toHaveBeenCalledTimes(2);
    });

    it('removes a new file and revokes its object URL', () => {
      const { result } = renderHook(() => useCarPhotosState([]));

      const fakeFile = new File(['test'], 'foto.jpg', { type: 'image/jpeg' });

      act(() => {
        result.current.handleFilesSelected([fakeFile]);
      });

      const previewUrl = result.current.newFiles[0].preview;
      if (!previewUrl) throw new Error('El archivo nuevo debe tener una vista previa');

      act(() => {
        result.current.handleRemoveNewFile(previewUrl);
      });

      expect(result.current.newFiles).toHaveLength(0);
      expect(result.current.totalPhotosCount).toBe(0);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith(previewUrl);
    });

    it('removes an existing photo and tracks it in removedPhotos', () => {
      const { result } = renderHook(() => useCarPhotosState(initialUrls));

      const photoToRemove = result.current.existingPhotos[0];

      act(() => {
        result.current.handleRemoveExistingPhoto(photoToRemove);
      });

      expect(result.current.existingPhotos).toHaveLength(1);
      expect(result.current.removedPhotos).toEqual([photoToRemove]);
      expect(result.current.totalPhotosCount).toBe(1);
    });

    it('removes only the selected file when preview generation fails', () => {
      vi.mocked(URL.createObjectURL).mockImplementation(() => { throw new Error('Preview unavailable'); });
      const { result } = renderHook(() => useCarPhotosState([]));
      const files = [new File(['a'], 'a.jpg'), new File(['b'], 'b.jpg')];
      act(() => result.current.handleFilesSelected(files));
      expect(result.current.newFiles.map(file => file.preview)).toEqual(['', '']);

      act(() => result.current.handleRemoveNewFile(files[0]));

      expect(result.current.newFiles).toEqual([files[1]]);
      expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    });

    it('keeps pending files when the requested removal has no matching file', () => {
      const { result } = renderHook(() => useCarPhotosState([]));
      const file = new File(['a'], 'a.jpg');
      act(() => result.current.handleFilesSelected([file]));
      act(() => result.current.handleRemoveNewFile('blob:unknown'));
      expect(result.current.newFiles).toEqual([file]);
      expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    });

    it('reorders existing photos properly', () => {
      const { result } = renderHook(() => useCarPhotosState(initialUrls));

      const reordered = [
        result.current.existingPhotos[1],
        result.current.existingPhotos[0],
      ];

      act(() => {
        result.current.handleReorderExistingPhotos(reordered);
      });

      expect(result.current.existingPhotos[0].url).toBe('https://photos.example/foto2.webp');
      expect(result.current.existingPhotos[1].url).toBe('https://photos.example/foto1.jpg');
    });

    it('assigns unique id to new files and reorders new files properly', () => {
      const { result } = renderHook(() => useCarPhotosState([]));

      const fakeFile1 = new File(['1'], 'auto1.jpg', { type: 'image/jpeg' });
      const fakeFile2 = new File(['2'], 'auto2.jpg', { type: 'image/jpeg' });

      act(() => {
        result.current.handleFilesSelected([fakeFile1, fakeFile2]);
      });

      expect(result.current.newFiles).toHaveLength(2);
      expect(result.current.newFiles[0].id).toBeDefined();
      expect(result.current.newFiles[1].id).toBeDefined();
      expect(result.current.newFiles[0].id).not.toBe(result.current.newFiles[1].id);

      const reordered = [
        result.current.newFiles[1],
        result.current.newFiles[0],
      ];

      act(() => {
        result.current.handleReorderNewFiles(reordered);
      });

      expect(result.current.newFiles[0].name).toBe('auto2.jpg');
      expect(result.current.newFiles[1].name).toBe('auto1.jpg');
    });

    it('resets photos and cleans up object URLs', () => {
      const { result } = renderHook(() => useCarPhotosState(initialUrls));

      const fakeFile = new File(['test'], 'foto.jpg', { type: 'image/jpeg' });
      act(() => {
        result.current.handleFilesSelected([fakeFile]);
      });

      act(() => {
        result.current.resetPhotos(['https://photos.example/nueva.jpg']);
      });

      expect(result.current.existingPhotos).toHaveLength(1);
      expect(result.current.existingPhotos[0].url).toBe('https://photos.example/nueva.jpg');
      expect(result.current.newFiles).toHaveLength(0);
      expect(result.current.removedPhotos).toHaveLength(0);
      expect(URL.revokeObjectURL).toHaveBeenCalled();
    });
  });
});
