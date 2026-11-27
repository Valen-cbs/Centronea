import { expect, it, vi } from 'vitest';
import { createPhotoUploadQueue } from '../../src/services/photoUploadQueue.js';

it('reanuda la subida desde las fotos ya registradas y conserva sus posiciones', async () => {
  const urls: Record<number, string> = {};
  const prepare = vi.fn(async (file: string) => file);
  const send = vi.fn(async (file: string) => `/${file}.webp`);
  const compensate = vi.fn();
  const upload = createPhotoUploadQueue({ prepare, send, compensate });
  const checkpoint = { urls, record: async (index: number, url: string) => { urls[index] = url; } };
  send.mockImplementationOnce(async () => '/first.webp').mockRejectedValueOnce(new TypeError('red interrumpida'));
  await expect(upload(['first', 'second'], null, undefined, checkpoint)).rejects.toThrow('red interrumpida');
  expect(urls).toEqual({ 0: '/first.webp' });
  expect(compensate).not.toHaveBeenCalled();
  expect(await upload(['first', 'second'], null, undefined, checkpoint)).toEqual(['/first.webp', '/second.webp']);
  expect(prepare.mock.calls).toEqual([['first'], ['second'], ['second']]);
});

it('siguen las subidas mientras una foto demora, con hasta tres turnos y orden estable', async () => {
  const pending = new Map<number, () => void>();
  let highWater = 0;
  const send = (photo: number) => new Promise<string>(resolve => {
    pending.set(photo, () => { pending.delete(photo); resolve(`https://photos.example/${photo}`); });
    highWater = Math.max(highWater, pending.size);
  });
  const compensate = vi.fn();
  const progress = vi.fn();
  const upload = createPhotoUploadQueue({ prepare: async photo => photo, send, compensate });
  const result = upload([1, 2, 3, 4, 5], null, progress);

  await vi.waitFor(() => expect([...pending.keys()]).toEqual([1, 2, 3]));
  pending.get(2)!();
  await vi.waitFor(() => expect([...pending.keys()]).toEqual([1, 3, 4]));
  pending.get(4)!();
  await vi.waitFor(() => expect([...pending.keys()]).toEqual([1, 3, 5]));
  for (const photo of [5, 3, 1]) pending.get(photo)!();

  await expect(result).resolves.toEqual([1, 2, 3, 4, 5].map(photo => `https://photos.example/${photo}`));
  expect(highWater).toBe(3);
  const updates = progress.mock.calls.map(([value]) => value);
  expect(updates[0]).toEqual({ phase: 'preparing-photos', completed: 0, total: 5 });
  expect(updates.some(value => value.phase === 'preparing-photos' && value.completed === 5)).toBe(true);
  expect(updates.filter(value => value.phase === 'uploading-photos').at(-1)).toEqual(
    { phase: 'uploading-photos', completed: 5, total: 5 },
  );
  expect(compensate).not.toHaveBeenCalled();
});
