import { beforeEach, expect, it, vi } from 'vitest';
const deps = vi.hoisted(() => ({ api: {post:vi.fn(),put:vi.fn(),delete:vi.fn()}, upload:vi.fn(),remove:vi.fn() }));
vi.mock('../../src/lib/apiClient.js', () => ({api:deps.api}));
vi.mock('../../src/lib/storage.js', () => ({uploadCarImages:deps.upload,removeCarImages:deps.remove}));
import { saveCar, deleteCar } from '../../src/services/carService.js';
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
