import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryReadCache } from '../../src/lib/memoryReadCache.js';
import { createAdminInventoryQueries } from '../../src/services/adminInventory.js';
import { createWorkQueue, type WorkEntry } from '../../src/services/adminWorkQueue.js';
import { createBrowserWorkStore } from '../../src/services/adminWorkStore.js';
import * as adminAuth from '../../src/lib/adminAuth.js';
import { getCachedAdminData, setCachedAdminData } from '../../src/services/adminDataCache.js';
import type { AdminReadCache } from '../../src/services/adminDataCache.js';
import type { CacheMetadata, CachePeekOptions, CacheReadOptions } from '../../src/lib/readCache.js';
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
    const copy = vi.fn(structuredClone);
    const memory = createMemoryReadCache({ maxEntries: 5, ttlMs: 60, staleMs: 1000, getScope: () => scope, copy });
    const cache: AdminReadCache = {
      peek: <T>(key: string, accept?: (value: T) => boolean, options?: CachePeekOptions) =>
        memory.peek(key, accept as ((value: unknown) => boolean) | undefined, options) as T | null,
      inspect: <T, Result extends CacheMetadata>(key: string, select: (value: Readonly<T>) => Result | null,
        accept?: (value: T) => boolean, options?: CachePeekOptions) =>
        memory.inspect(key, value => select(value as Readonly<T>), accept as CacheReadOptions<unknown>['accept'], options),
      joinPending: <T>(key: string) => memory.joinPending(key) as Promise<T> | null,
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
    const cloned = copy.mock.calls.length;
    expect(query.version()).toBe('5');
    expect(query.version()).toBe('5');
    expect(copy.mock.calls.length).toBe(cloned);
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
  type Command = { keys: string[]; value: string; after?: string[] };
  type Receipt = { result: string };
  type Preparation = { url: string };

  it('ordena trabajos de la misma unidad y deja avanzar otras unidades', async () => {
    const stop = deferred<void>();
    const executed: string[] = [];
    let seq = 0;
    const work = createWorkQueue<Command, Receipt, Preparation>({
      store: createBrowserWorkStore<WorkEntry<Command, Receipt, Preparation>>(),
      session: () => ({ account: 'admin', stamp: 'same' }),
      newId: () => String(++seq),
      retryable: () => false,
      async execute(entry, { previous }) {
        executed.push(entry.command.value);
        if (entry.command.value === 'first') await stop.promise;
        if (entry.command.value === 'second') expect(previous('1')).toEqual({ result: 'first' });
        return { result: entry.command.value };
      },
    });
    await work.enqueue({ keys: ['auto-1'], value: 'first' });
    await work.enqueue({ keys: ['auto-1'], value: 'second', after: ['1'] });
    await work.enqueue({ keys: ['auto-2'], value: 'independent' });
    await vi.waitFor(() => expect(executed).toEqual(['first', 'independent']));
    stop.resolve();
    await vi.waitFor(() => expect(work.snapshot().every(entry => entry.status === 'confirmed')).toBe(true));
    expect(executed).toEqual(['first', 'independent', 'second']);
  });

  it('retoma la misma operación y sus archivos preparados tras un cambio de sesión', async () => {
    const stop = deferred<void>();
    let stamp: string | null = 'first';
    const upload = vi.fn();
    const store = createBrowserWorkStore<WorkEntry<Command, Receipt, Preparation>>();
    const work = createWorkQueue<Command, Receipt, Preparation>({
      store,
      session: () => stamp ? { account: 'admin', stamp } : null,
      newId: () => 'same-operation',
      retryable: () => false,
      async execute(entry, { assertSession, stage }) {
        if (!entry.preparation) {
          upload();
          await stage({ url: 'already-uploaded' });
          await stop.promise;
        }
        assertSession();
        return { result: 'ok' };
      },
    });
    const id = await work.enqueue({ keys: ['vehicle'], value: 'photo' });
    await vi.waitFor(async () => expect((await store.get('admin', id))?.preparation?.url).toBe('already-uploaded'));
    stamp = null;
    work.syncSession();
    stop.resolve();
    stamp = 'second';
    work.syncSession();
    await vi.waitFor(() => expect(work.snapshot()[0]).toMatchObject({ id, status: 'confirmed' }));
    expect(upload).toHaveBeenCalledOnce();
  });

  it('respeta el orden de un vehículo desde dos pestañas y comparte el recibo de la primera', async () => {
    const stop = deferred<void>();
    const store = createBrowserWorkStore<WorkEntry<Command, Receipt, Preparation>>();
    const locks = new Map<string, Promise<unknown>>();
    const executed: string[] = [];
    let seq = 0;
    const options = {
      store, session: () => ({ account: 'admin', stamp: 'account-session' }),
      newId: () => String(++seq), retryable: () => false,
      exclusive<T>(key: string, run: () => Promise<T>) {
        const result = (locks.get(key) ?? Promise.resolve()).then(run);
        locks.set(key, result.catch(() => {}));
        return result;
      },
      async execute(entry: WorkEntry<Command, Receipt, Preparation>, { previous }: { previous(id: string): Receipt | undefined }) {
        executed.push(entry.command.value);
        if (entry.command.value === 'first') await stop.promise;
        else expect(previous('1')).toEqual({ result: 'first' });
        return { result: entry.command.value };
      },
    };
    const first = createWorkQueue(options);
    const second = createWorkQueue(options);
    first.syncSession();
    second.syncSession();
    await first.enqueue({ keys: ['vehicle:1'], value: 'first' });
    await second.enqueue({ keys: ['vehicle:1'], value: 'second', after: ['1'] });
    await vi.waitFor(() => expect(executed).toEqual(['first']));
    stop.resolve();
    await vi.waitFor(async () => expect((await store.read('admin')).every(entry => entry.status === 'confirmed')).toBe(true));
    await second.refresh();
    expect(second.snapshot().map(entry => entry.status)).toEqual(['confirmed', 'confirmed']);
    expect(executed).toEqual(['first', 'second']);
  });
});

it('normaliza el tipo de audio que envían Safari y Chrome', () => {
  expect(transcribeSchema.parse({ audio: 'AAAA', mimeType: 'audio/mp4; codecs="mp4a.40.2"' }).mimeType).toBe('audio/mp4');
  expect(transcribeSchema.parse({ audio: 'AAAA', mimeType: 'audio/webm;codecs=opus' }).mimeType).toBe('audio/webm');
  expect(transcribeSchema.safeParse({ audio: 'AAAA', mimeType: 'video/mp4' }).success).toBe(false);
});
