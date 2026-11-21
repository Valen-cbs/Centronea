import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryReadCache } from '../../src/lib/memoryReadCache.js';
import { createAdminInventoryQueries } from '../../src/services/adminInventory.js';
import { createAdminVehicleWork, vehicleWorkKey, VehicleSessionChanged } from '../../src/services/adminVehicleWork.js';
import { startDictationPreview } from '../../src/services/audio/dictationPreview.js';
import * as adminAuth from '../../src/lib/adminAuth.js';
import { getCachedAdminData, setCachedAdminData } from '../../src/services/adminDataCache.js';
import type { AdminReadCache } from '../../src/services/adminDataCache.js';
import type { CachePeekOptions, CacheReadOptions } from '../../src/lib/readCache.js';
import type { AdminVehicleRow, CatalogPage } from '../../src/types/catalog.js';
import { transcribeSchema } from '../../api/_schemas/mediaSchemas.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('inventario privado', () => {
  it('reusa una copia vencida mientras comparte la revalidación y la elimina al cambiar de sesión', async () => {
    let now = 100;
    let scope = 'first';
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const memory = createMemoryReadCache({ maxEntries: 5, ttlMs: 60, staleMs: 1000, getScope: () => scope });
    const cache: AdminReadCache = {
      peek: <T>(key: string, accept?: (value: T) => boolean, options?: CachePeekOptions) =>
        memory.peek(key, accept as ((value: unknown) => boolean) | undefined, options) as T | null,
      read: <T>(key: string, read: () => Promise<T>, options?: CacheReadOptions<T>) =>
        memory.read(key, read, options as CacheReadOptions<unknown>) as Promise<T>,
      invalidate: memory.invalidate,
    };
    const first = { data: [{ id: 'old', propietario: null }], total: 1, version: '5' };
    const next = deferred<CatalogPage<AdminVehicleRow>>();
    const readInventory = vi.fn<() => Promise<CatalogPage<AdminVehicleRow>>>()
      .mockResolvedValueOnce(first).mockReturnValueOnce(next.promise);
    const query = createAdminInventoryQueries({ cache, readInventory, getKnownVersion: () => '5' });
    expect(await query.snapshot()).toEqual(first);
    now += 300_001;
    const published = query.rows();
    const overview = query.snapshot();
    expect(query.peek()).toBeNull();
    expect(query.peek({ allowStale: true })).toEqual(first);
    const failure = expect(Promise.all([published, overview])).rejects.toThrow('sin conexión');
    next.reject(new Error('sin conexión'));
    await failure;
    expect(readInventory).toHaveBeenCalledTimes(2);
    expect(query.peek({ allowStale: true })).toEqual(first);
    scope = 'second';
    expect(query.peek({ allowStale: true })).toBeNull();
  });

  it('deja de servir datos retenidos cuando se cumplen las doce horas de la sesión', () => {
    const loggedAt = '2026-11-21T08:00:00.000Z';
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.parse(loggedAt));
    vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'private-cache-test', loggedAt });
    setCachedAdminData('session:check', { total: 1 });
    const retained = () => getCachedAdminData('session:check', undefined, { allowStale: true });
    now.mockReturnValue(Date.parse('2026-11-21T19:59:59.000Z'));
    expect(retained()).toEqual({ total: 1 });
    now.mockReturnValue(Date.parse('2026-11-21T20:00:00.000Z'));
    expect(retained()).toBeNull();
  });
});

describe('escrituras en segundo plano', () => {
  const photo = { id: 'one', index: 0, originalUrl: '/old.webp', file: new File(['fixture'], 'crop.webp') };
  const crop = { kind: 'crop', photo } as const;
  const key = vehicleWorkKey(photo.id);

  it('reserva sólo la ficha afectada y mantiene el archivo para recuperarse de un error', async () => {
    const work = createAdminVehicleWork(() => 'first');
    const pending = deferred<string[]>();
    const save = work.run(key, crop, () => pending.promise);
    expect(work.hasPending()).toBe(true);
    expect(work.get(key)?.status).toBe('pending');
    await expect(work.run(key, crop, () => Promise.resolve([]))).rejects.toThrow('Ya hay un cambio');
    await expect(work.run(vehicleWorkKey('another'), crop, () => Promise.resolve(['ok']))).resolves.toEqual(['ok']);
    pending.reject(new Error('conflicto'));
    await expect(save).rejects.toThrow('conflicto');
    expect(work.get(key)).toEqual({ status: 'failed', work: crop, error: 'conflicto' });
    expect(work.hasPending()).toBe(false);
    work.discard(key);
    expect(work.get(key)).toBeUndefined();
  });

  it('impide que una operación de la sesión anterior envíe el siguiente archivo', async () => {
    let session = 'first';
    const work = createAdminVehicleWork(() => session);
    const pause = deferred<void>();
    const upload = vi.fn();
    const run = work.run(key, crop, async ({ assertSession }) => {
      await pause.promise;
      assertSession();
      upload();
    });
    session = 'second';
    pause.resolve();
    await expect(run).rejects.toBeInstanceOf(VehicleSessionChanged);
    expect(upload).not.toHaveBeenCalled();
    expect(work.get(key)).toBeUndefined();
  });
});

it('detiene la vista previa pendiente al cerrar el micrófono e ignora su respuesta tardía', async () => {
  vi.useFakeTimers();
  const pending = deferred<string>();
  const transcribe = vi.fn(() => pending.promise);
  const onText = vi.fn();
  const audio = new Blob([new Uint8Array(3000)], { type: 'audio/webm' });
  const preview = startDictationPreview({ readAudio: () => audio, service: { transcribe }, onText });
  await vi.advanceTimersByTimeAsync(1399);
  expect(transcribe).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(transcribe).toHaveBeenCalledExactlyOnceWith(audio, { context: 'admin', preview: true, signal: expect.any(AbortSignal) });
  preview.stop();
  pending.resolve('Texto tardío');
  await vi.advanceTimersByTimeAsync(20000);
  expect(onText).not.toHaveBeenCalled();
  expect(transcribe).toHaveBeenCalledOnce();
});

it('normaliza el tipo de audio que envían Safari y Chrome', () => {
  expect(transcribeSchema.parse({ audio: 'AAAA', mimeType: 'audio/mp4; codecs="mp4a.40.2"' }).mimeType).toBe('audio/mp4');
  expect(transcribeSchema.parse({ audio: 'AAAA', mimeType: 'audio/webm;codecs=opus' }).mimeType).toBe('audio/webm');
  expect(transcribeSchema.safeParse({ audio: 'AAAA', mimeType: 'video/mp4' }).success).toBe(false);
});
