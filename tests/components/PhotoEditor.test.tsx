/** @vitest-environment happy-dom */
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
const mocks = vi.hoisted(() => ({ preview: vi.fn(), load: vi.fn(), render: vi.fn() }));
vi.mock('../../src/lib/photoEditor.js', async importOriginal => ({
  ...await importOriginal(), loadPhotoPreview: mocks.preview, loadEditableImage: mocks.load, renderPhotoEdit: mocks.render,
}));
import PhotoEditor from '../../src/components/admin/PhotoEditor.jsx';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const photo = { url: 'https://photos.example/autos/current.webp', history: [] };
const open = (overrides = {}) => {
  mocks.load.mockResolvedValue({ src: photo.url, naturalWidth: 1600, naturalHeight: 1200 });
  mocks.preview.mockResolvedValue({ src: photo.url, naturalWidth: 1600, naturalHeight: 1200 });
  const props = { photo, onApply: vi.fn(), onRestore: vi.fn(), onClose: vi.fn(), ...overrides };
  render(<PhotoEditor {...props} />);
  return props;
};
it('sólo ofrece restaurar dentro del editor cuando hay una versión anterior', async () => {
  open();
  await screen.findByAltText('Imagen para recortar');
  expect(screen.queryByRole('button', { name: 'Restaurar versión anterior' })).toBeNull();
  expect(screen.getByRole('dialog', { name: 'Recortar imagen' })).toBeTruthy();
  expect(screen.queryByRole('spinbutton')).toBeNull();
  cleanup();
  const props = open({ photo: { ...photo, history: [{ url: 'https://photos.example/autos/original.webp' }] } });
  await screen.findByAltText('Imagen para recortar');
  fireEvent.click(screen.getByRole('button', { name: 'Restaurar versión anterior' }));
  expect(props.onRestore).toHaveBeenCalledOnce();
  expect(props.onClose).toHaveBeenCalledOnce();
  expect(props.onApply).not.toHaveBeenCalled();
});
it('mantiene abierto el editor si no puede encolar la restauración', async () => {
  const onRestoreOriginal = vi.fn().mockRejectedValueOnce(new Error('No se pudo registrar el cambio.'));
  const props = open({ quiet: true, onRestoreOriginal, photo: { ...photo, history: [{ url: photo.url, savedAt: '2026-01-01' }] } });
  await screen.findByAltText('Imagen para recortar');
  fireEvent.click(screen.getByRole('button', { name: 'Restablecer original' }));
  expect((await screen.findByRole('alert')).textContent).toBe('No se pudo registrar el cambio.');
  expect(props.onClose).not.toHaveBeenCalled();
  expect(onRestoreOriginal).toHaveBeenCalledOnce();
});
it('cancelar descarta el recorte sin aplicar cambios al formulario', async () => {
  const props = open();
  await screen.findByAltText('Imagen para recortar');
  fireEvent.click(screen.getByRole('button', { name: '1:1' }));
  expect(screen.getByRole('button', { name: '1:1' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByText('Cancelar'));
  expect(props.onClose).toHaveBeenCalledOnce();
  expect(props.onApply).not.toHaveBeenCalled();
  expect(props.onRestore).not.toHaveBeenCalled();
  expect(mocks.load).not.toHaveBeenCalled();
});
it('permite ajustar el recorte antes de preparar el archivo editable y conserva el control al fallar el servidor', async () => {
  const props = open();
  mocks.load.mockRejectedValueOnce(new Error('Servidor no disponible'));
  await screen.findByAltText('Imagen para recortar');
  expect(mocks.load).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '1:1' }));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Aplicar' }).disabled).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
  await screen.findByRole('alert');
  expect(props.onApply).not.toHaveBeenCalled();
  expect(props.onClose).not.toHaveBeenCalled();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cancelar' }).disabled).toBe(false);
});
it('aplica la proporción elegida sólo al confirmar', async () => {
  const file = new File(['crop'], 'foto.webp', { type: 'image/webp' });
  mocks.render.mockResolvedValue(file);
  const props = open();
  await screen.findByAltText('Imagen para recortar');
  fireEvent.click(screen.getByRole('button', { name: '1:1' }));
  fireEvent.click(screen.getByText('Aplicar'));
  await vi.waitFor(() => expect(props.onApply).toHaveBeenCalledWith(file));
  expect(mocks.render).toHaveBeenCalledWith(expect.anything(), { x: .125, y: 0, width: .75, height: 1 }, { width: 1200, height: 1200 });
  expect(props.onClose).toHaveBeenCalledOnce();
});

it('muestra el progreso, propaga el error de guardado y reutiliza el recorte al reintentar', async () => {
  const file = new File(['crop'], 'foto.webp', { type: 'image/webp' });
  mocks.render.mockResolvedValue(file);
  let fail: ((error: Error) => void) | undefined;
  const onApply = vi.fn().mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }))
    .mockResolvedValueOnce(undefined);
  const { onClose } = open({ onApply });
  await screen.findByAltText('Imagen para recortar');
  fireEvent.click(screen.getByRole('button', { name: '1:1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
  expect(screen.getByRole('status').textContent).toBe('Preparando recorte…');
  await screen.findByText('Aplicando recorte…');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Aplicar' }).disabled).toBe(true);
  const rejectSave = fail;
  if (!rejectSave) throw new Error('La confirmación del recorte debe quedar pendiente');
  await act(async () => { rejectSave(new Error('La foto cambió.')); });
  expect(screen.getByRole('alert').textContent).toBe('La foto cambió.');
  expect(onClose).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
  await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(mocks.render).toHaveBeenCalledOnce();
  expect(onApply.mock.calls).toEqual([[file], [file]]);
});
