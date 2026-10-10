/** @vitest-environment happy-dom */
import { beforeEach, expect, it, vi } from 'vitest';
const deps = vi.hoisted(() => ({ api: {invalidateCatalogRequests:vi.fn(),post:vi.fn(),put:vi.fn(),delete:vi.fn()}, upload:vi.fn(),remove:vi.fn() }));
vi.mock('../../src/lib/apiClient.js', () => ({api:deps.api}));
vi.mock('../../src/lib/storage.js', () => ({uploadCarImages:deps.upload,removeCarImages:deps.remove}));
import { saveCar, deleteCar, restoreCar, emptyTrashCars, markCarSold, unmarkCarSold, permanentlyDeleteCar } from '../../src/services/carService.js';
import { readCatalogSnapshot, saveCatalogSnapshot } from '../../src/lib/catalogCache.js';
const input = {values:{marca:'Ford',modelo:'Ranger',anio:2023,precio:100,estado:'Usado'},newFiles:[{}]};
beforeEach(() => { for(const fn of Object.values(deps.api)) fn.mockReset(); deps.upload.mockReset().mockResolvedValue(['https://photos.example/autos/a.webp']);deps.remove.mockReset().mockResolvedValue(); });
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
it('delegates deletion to the server without a second R2 deletion', async () => {
  deps.api.delete.mockResolvedValue({ok:true});
  await deleteCar({id:'one',fotos:['https://photos.example/autos/a.webp']});
  expect(deps.remove).not.toHaveBeenCalled();
});
it('delegates restore to the server and clears cache', async () => {
  deps.api.post.mockResolvedValue({ok:true,id:'one'});
  const res = await restoreCar({id:'one'});
  expect(deps.api.post).toHaveBeenCalledWith('/api/autos/one?action=restore');
  expect(res).toEqual({ok:true,id:'one'});
});
it('delegates empty trash to the server and clears cache', async () => {
  deps.api.post.mockResolvedValue({ok:true,count:5});
  const res = await emptyTrashCars();
  expect(deps.api.post).toHaveBeenCalledWith('/api/autos?action=empty-trash');
  expect(res).toEqual({ok:true,count:5});
});
it.each([[markCarSold, 'sell'], [unmarkCarSold, 'unsell'], [permanentlyDeleteCar, 'permanent-delete']])('invalidates the local catalog after an archive transition', async (operation, action) => {
  saveCatalogSnapshot([{ id: 'one' }], 1);
  expect(readCatalogSnapshot()?.total).toBe(1);
  deps.api.post.mockResolvedValue({ ok: true });
  await operation({ id: 'one' });
  expect(deps.api.post).toHaveBeenCalledWith(`/api/autos/one?action=${action}`);
  expect(readCatalogSnapshot()).toBeNull();
  expect(deps.remove).not.toHaveBeenCalled();
});

it('does not expose background photo cleanup as a failed permanent deletion', async () => {
  deps.api.post.mockResolvedValue({ ok: true, cleanupPending: true });
  const result = await permanentlyDeleteCar({ id: 'one' });
  expect(result).toMatchObject({ ok: true, cleanupPending: false });
});
