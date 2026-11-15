/** @vitest-environment happy-dom */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
const mocks = vi.hoisted(() => ({ load: vi.fn(), render: vi.fn() }));
vi.mock('../../src/lib/photoEditor.js', async importOriginal => ({
  ...await importOriginal(), loadEditableImage: mocks.load, renderPhotoEdit: mocks.render,
}));
import PhotoEditor from '../../src/components/admin/PhotoEditor.jsx';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const photo = { url: 'https://photos.example/autos/current.webp', history: [] };
const open = (overrides = {}) => {
  mocks.load.mockResolvedValue({ src: photo.url, naturalWidth: 1600, naturalHeight: 1200 });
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
it('cancelar descarta el recorte sin aplicar cambios al formulario', async () => {
  const props = open();
  await screen.findByAltText('Imagen para recortar');
  fireEvent.click(screen.getByRole('button', { name: '1:1' }));
  expect(screen.getByRole('button', { name: '1:1' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByText('Cancelar'));
  expect(props.onClose).toHaveBeenCalledOnce();
  expect(props.onApply).not.toHaveBeenCalled();
  expect(props.onRestore).not.toHaveBeenCalled();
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
