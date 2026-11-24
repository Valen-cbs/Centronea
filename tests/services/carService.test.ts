/** @vitest-environment happy-dom */
import { createCarFormValues } from '../../src/lib/carFormState.js';
import { requireTestValue } from '../helpers/requireTestValue.js';
import { beforeEach, expect, it, vi } from 'vitest';
const deps = vi.hoisted(() => ({ api: {invalidateCatalogRequests:vi.fn(),post:vi.fn(),put:vi.fn(),delete:vi.fn()}, upload:vi.fn(),remove:vi.fn() }));
vi.mock('../../src/lib/apiClient.js', () => ({api:deps.api}));
vi.mock('../../src/lib/storage.js', () => ({uploadCarImages:deps.upload,removeCarImages:deps.remove}));
import { saveCar, deleteCar, restoreCar, emptyTrashCars, markCarSold, unmarkCarSold, permanentlyDeleteCar, assignCarOwner, saveCarPhoto } from '../../src/services/carService.js';
import { readCatalogSnapshot, saveCatalogSnapshot } from '../../src/lib/catalogCache.js';
const accepted = { ok: true, version: null };
const input: Parameters<typeof saveCar>[0] = {values:{...createCarFormValues(null),marca:'Ford',modelo:'Ranger',anio:2023,kilometros:100,precio:100,estado:'Usado'},newFiles:[new File(['photo'], 'upload.webp', { type: 'image/webp' })]};
beforeEach(() => { for(const fn of Object.values(deps.api)) fn.mockReset(); deps.upload.mockReset().mockResolvedValue(['https://photos.example/autos/a.webp']);deps.remove.mockReset().mockResolvedValue(undefined); });
it('guarda las ediciones y sus versiones anteriores sin mover la portada', async () => {
  const current = new File(['current'], 'current.webp');
  const original = new File(['original'], 'original.jpg');
  const savedAt = '2026-11-15T12:00:00.000Z';
  deps.upload.mockResolvedValue(['https://photos.example/autos/current.webp', 'https://photos.example/autos/original.webp']);
  deps.api.post.mockResolvedValue({ ...accepted, id: 'one' });
  await saveCar({ values: input.values, existingPhotos: [
    { url: 'blob:current', pendingFile: current, history: [{ file: original, savedAt }] },
    { url: 'https://photos.example/autos/second.webp', history: [] },
  ] });
  const publicationId = deps.api.post.mock.calls[0][2].headers['Idempotency-Key'];
  expect(deps.upload).toHaveBeenCalledWith([current, original], publicationId);
  expect(deps.api.post.mock.calls[0][1]).toMatchObject({
    fotos: ['https://photos.example/autos/current.webp', 'https://photos.example/autos/second.webp'],
    fotos_historial: { 'https://photos.example/autos/current.webp': [{ url: 'https://photos.example/autos/original.webp', savedAt }] },
  });
});

it('restaura una URL guardada sin volver a subir ni recomprimir su versión anterior', async () => {
  deps.upload.mockResolvedValue([]);
  deps.api.put.mockResolvedValue(accepted);
  await saveCar({ id: 'one', values: input.values, existingPhotos: [{ url: 'https://photos.example/autos/original.webp', history: [] }] });
  expect(deps.upload).toHaveBeenCalledWith([], 'one');
  expect(deps.api.put.mock.calls[0][1]).toMatchObject({ fotos: ['https://photos.example/autos/original.webp'], fotos_historial: {} });
});
it('compensates uploads after a confirmed rejection', async () => {
  deps.api.post.mockRejectedValue(Object.assign(new Error('invalid'),{status:400}));
  await expect(saveCar(input)).rejects.toThrow('invalid');
  expect(deps.remove).toHaveBeenCalledOnce();
});
it('preserves uploaded photos if a network interruption leaves the commit uncertain', async () => {
  deps.api.post.mockRejectedValue(new Error('network disconnected'));
  await expect(saveCar(input)).rejects.toThrow('network');
  expect(deps.remove).not.toHaveBeenCalled();
});

it('reintenta una publicación incierta con la misma clave y las fotos ya subidas', async () => {
  const creation: Parameters<typeof saveCar>[0]['creation'] = {};
  deps.api.post.mockRejectedValueOnce(new Error('network disconnected'))
    .mockRejectedValueOnce(Object.assign(new Error('expired session'), { status: 401 }))
    .mockResolvedValue({ ...accepted, id: 'one' });
  await expect(saveCar({ ...input, creation })).rejects.toThrow('network');
  await expect(saveCar({ ...input, creation })).rejects.toThrow('expired session');
  await expect(saveCar({ ...input, creation })).resolves.toMatchObject({ id: 'one' });
  expect(deps.upload).toHaveBeenCalledOnce();
  expect(deps.remove).not.toHaveBeenCalled();
  expect(deps.api.post.mock.calls[0][2].headers['Idempotency-Key']).toEqual(expect.any(String));
  expect(deps.upload.mock.calls[0][1]).toBe(deps.api.post.mock.calls[0][2].headers['Idempotency-Key']);
  expect(deps.api.post.mock.calls.every(call => JSON.stringify(call) === JSON.stringify(deps.api.post.mock.calls[0]))).toBe(true);
  expect(creation.pending).toBeUndefined();
});

it('conserva las fotos y no publica una confirmación si el servidor responde con un recibo inválido', async () => {
  deps.api.post.mockResolvedValue({ ok: true, version: 123 });
  const listener = vi.fn();
  window.addEventListener('centronea:admin-inventory-changed', listener);
  try {
    await expect(saveCar(input)).rejects.toThrow('No se pudo confirmar la operación');
    expect(deps.api.post).toHaveBeenCalledOnce();
    expect(deps.remove).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  } finally {
    window.removeEventListener('centronea:admin-inventory-changed', listener);
  }
});
it.each([
  ['create', undefined],
  ['update', undefined],
  ['create', {}],
  ['update', {}],
])('returns a confirmed %s when browser crypto is %j', async (action, browserCrypto) => {
  vi.stubGlobal('crypto', browserCrypto);
  const id = '00000000-0000-4000-8000-000000000001';
  const response = { ...accepted, id };
  if (action === 'create') deps.api.post.mockResolvedValueOnce({ id }).mockResolvedValueOnce(response);
  else deps.api.put.mockResolvedValueOnce(response);
  const listener = vi.fn();
  window.addEventListener('centronea:admin-inventory-changed', listener);
  try {
    await expect(saveCar({ ...input, ...(action === 'update' ? { id } : {}) })).resolves.toEqual(response);
    expect(deps.upload).toHaveBeenCalledExactlyOnceWith(input.newFiles, id);
    if (action === 'create') {
      expect(deps.api.post).toHaveBeenNthCalledWith(1, '/api/autos?action=allocate-id');
      expect(deps.api.post).toHaveBeenNthCalledWith(2, '/api/autos', expect.any(Object), { headers: { 'Idempotency-Key': id } });
    } else {
      expect(deps.api.post).not.toHaveBeenCalled();
      expect(deps.api.put).toHaveBeenCalledOnce();
    }
    expect(listener).toHaveBeenCalledOnce();
    expect(listener.mock.calls[0][0].detail).toMatchObject({ action, id, nonce: expect.any(String) });
    expect(deps.remove).not.toHaveBeenCalled();
  } finally {
    window.removeEventListener('centronea:admin-inventory-changed', listener);
    vi.unstubAllGlobals();
  }
});
it('delegates deletion to the server without a second R2 deletion', async () => {
  deps.api.delete.mockResolvedValue({ ...accepted, cleanupPending: false });
  const vehicle = { id: 'one', fotos: ['https://photos.example/autos/a.webp'] };
  await deleteCar(vehicle);
  expect(deps.remove).not.toHaveBeenCalled();
});
it('saves a crop with one partial mutation and compensates uploads only after a confirmed rejection', async () => {
  const input = { id: 'one', index: 1, originalUrl: 'https://photos.example/original.webp', file: new File(['crop'], 'crop.webp', { type: 'image/webp' }) };
  const fotos = ['https://photos.example/cover.webp', 'https://photos.example/autos/a.webp'];
  deps.api.post.mockResolvedValueOnce({ ...accepted, fotos });
  await expect(saveCarPhoto(input)).resolves.toEqual(fotos);
  expect(deps.api.post).toHaveBeenCalledExactlyOnceWith('/api/autos/one?action=update-photo', {
    index: 1, originalUrl: input.originalUrl, url: fotos[1],
  });
  expect(deps.api.put).not.toHaveBeenCalled();
  deps.api.post.mockRejectedValueOnce(Object.assign(new Error('La foto cambió'), { status: 409 }));
  await expect(saveCarPhoto(input)).rejects.toThrow('La foto cambió');
  expect(deps.remove).toHaveBeenCalledWith([fotos[1]]);
  deps.remove.mockClear();
  deps.api.post.mockRejectedValueOnce(new Error('Failed to fetch'));
  await expect(saveCarPhoto(input)).rejects.toThrow('Failed to fetch');
  deps.api.post.mockRejectedValueOnce(Object.assign(new Error('Sin confirmación'), { status: 503 }));
  await expect(saveCarPhoto(input)).rejects.toThrow('Sin confirmación');
  expect(deps.remove).not.toHaveBeenCalled();
});
it('assigns an owner with a partial write and clears the catalog only after confirmation', async () => {
  saveCatalogSnapshot([{ id: 'one' }], 1);
  const { promise, resolve: confirm } = Promise.withResolvers<unknown>();
  deps.api.post.mockReturnValueOnce(promise);
  const pending = assignCarOwner('one', 'Otra entidad', '  Agencia Sur  ');
  expect(deps.api.post).toHaveBeenCalledExactlyOnceWith('/api/autos/one?action=assign-owner', {
    propietario: 'Otra entidad', propietario_entidad: 'Agencia Sur',
  });
  expect(readCatalogSnapshot()?.total).toBe(1);
  const receipt = { ok: true, id: 'one', propietario: 'Otra entidad', propietario_entidad: 'Agencia Sur', version: null };
  confirm(receipt);
  await expect(pending).resolves.toEqual(receipt);
  expect(readCatalogSnapshot()).toBeNull();
  expect(deps.upload).not.toHaveBeenCalled();
  expect(deps.remove).not.toHaveBeenCalled();
});
it('delegates restore to the server and clears cache', async () => {
  deps.api.post.mockResolvedValue({ ...accepted, id: 'one', sold_at: null });
  const res = await restoreCar({id:'one'});
  expect(deps.api.post).toHaveBeenCalledWith('/api/autos/one?action=restore');
  expect(res).toEqual({ ...accepted, id: 'one', sold_at: null });
});
it('delegates empty trash to the server and clears cache', async () => {
  deps.api.post.mockResolvedValue({ ...accepted, count: 5 });
  const res = await emptyTrashCars();
  expect(deps.api.post).toHaveBeenCalledWith('/api/autos?action=empty-trash');
  expect(res).toEqual({ ...accepted, count: 5 });
});
it.each([[markCarSold, 'sell'], [unmarkCarSold, 'unsell'], [permanentlyDeleteCar, 'permanent-delete']])('invalidates the local catalog after an archive transition', async (operation, action) => {
  saveCatalogSnapshot([{ id: 'one' }], 1);
  expect(readCatalogSnapshot()?.total).toBe(1);
  deps.api.post.mockResolvedValue({ ...accepted, id: 'one', sold_at: null, cleanupPending: false });
  await operation({ id: 'one' });
  expect(deps.api.post).toHaveBeenCalledWith(`/api/autos/one?action=${action}`);
  expect(readCatalogSnapshot()).toBeNull();
  expect(deps.remove).not.toHaveBeenCalled();
});

it('does not expose background photo cleanup as a failed permanent deletion', async () => {
  deps.api.post.mockResolvedValue({ ...accepted, id: 'one', cleanupPending: true });
  const result = await permanentlyDeleteCar({ id: 'one' });
  expect(result).toMatchObject({ ok: true, cleanupPending: false });
});

it.each([
  ['create', () => saveCar(input)],
  ['update', () => saveCar({ ...input, id: 'one' })],
  ['delete', () => deleteCar({ id: 'one' })],
  ['restore', () => restoreCar({ id: 'one' })],
  ['sell', () => markCarSold({ id: 'one' })],
  ['unsell', () => unmarkCarSold({ id: 'one' })],
  ['permanent-delete', () => permanentlyDeleteCar({ id: 'one' })],
  ['empty-trash', () => emptyTrashCars()],
])('announces %s only after the server confirms the write', async (action, operation) => {
  const { promise: response, resolve: confirm } = Promise.withResolvers<unknown>();
  for (const method of ['post', 'put', 'delete'] as const) deps.api[method].mockReturnValue(response);
  saveCatalogSnapshot([{ id: 'one' }], 1);
  const listener = vi.fn((_event: Event) => readCatalogSnapshot());
  window.addEventListener('centronea:admin-inventory-changed', listener);
  try {
    const pending = operation();
    expect(listener).not.toHaveBeenCalled();
    expect(readCatalogSnapshot()?.total).toBe(1);
    confirm({ ...accepted, id: 'one', cleanupPending: false, sold_at: null, count: 1 });
    await pending;
    expect(listener).toHaveBeenCalledOnce();
    if (action === 'update') {
      expect(listener.mock.results[0].value).toMatchObject({ data: [{ id: 'one' }], retainedAfterEdit: true });
    } else {
      expect(listener.mock.results[0].value).toBeNull();
    }
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ detail: expect.objectContaining({ action, id: action === 'empty-trash' ? null : 'one' }) }));
    const signal = JSON.parse(requireTestValue(localStorage.getItem('centronea_admin_inventory_change'), 'saved inventory event'));
    expect(Object.keys(signal).sort()).toEqual(['action', 'id', 'nonce']);
  } finally { window.removeEventListener('centronea:admin-inventory-changed', listener); }
});
