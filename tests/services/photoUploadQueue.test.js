import { expect, it, vi } from 'vitest';
import { createPhotoUploadQueue } from '../../src/services/photoUploadQueue.js';

it('siguen las subidas mientras una foto demora, con hasta tres turnos y orden estable', async () => {
  const pending = new Map();
  let highWater = 0;
  const send = (photo) => new Promise(resolve => {
    pending.set(photo, () => { pending.delete(photo); resolve(`https://photos.example/${photo}`); });
    highWater = Math.max(highWater, pending.size);
  });
  const compensate = vi.fn();
  const progress = vi.fn();
  const upload = createPhotoUploadQueue({ prepare: async photo => photo, send, compensate });
  const result = upload([1, 2, 3, 4, 5], null, progress);

  await vi.waitFor(() => expect([...pending.keys()]).toEqual([1, 2, 3]));
  pending.get(2)();
  await vi.waitFor(() => expect([...pending.keys()]).toEqual([1, 3, 4]));
  pending.get(4)();
  await vi.waitFor(() => expect([...pending.keys()]).toEqual([1, 3, 5]));
  for (const photo of [5, 3, 1]) pending.get(photo)();

  await expect(result).resolves.toEqual([1, 2, 3, 4, 5].map(photo => `https://photos.example/${photo}`));
  expect(highWater).toBe(3);
  expect(progress.mock.calls.map(([value]) => value)).toEqual(Array.from({ length: 6 }, (_, completed) => ({ completed, total: 5 })));
  expect(compensate).not.toHaveBeenCalled();
});
