import type { CacheMetadata, CachePeekOptions, CacheReadOptions, ReadCache } from './readCache.js';
import { CacheScopeChangedError } from './readCache.js';

interface Entry<Value> {
  value?: { data: Value; expiresAt: number };
  pending?: Promise<Value>;
}

export function createMemoryReadCache<Value>({ maxEntries, ttlMs: defaultTtl, copy = value => value,
  getScope = () => 'public', staleMs = 0,
}: {
  maxEntries: number;
  ttlMs: number;
  copy?: (value: Value) => Value;
  getScope?: () => string | null;
  staleMs?: number;
}): ReadCache<Value> {
  const entries = new Map<string, Entry<Value>>();
  let scope: string | null = null;
  let scopeVersion = 0;

  function currentScope() {
    const next = getScope();
    if (next !== scope) {
      entries.clear();
      scope = next;
      scopeVersion++;
    }
    return scope;
  }

  function assertScope(version: number) {
    currentScope();
    if (scopeVersion !== version) throw new CacheScopeChangedError();
  }

  function trim() {
    for (const [key, entry] of entries) {
      if (entries.size <= maxEntries) break;
      if (!entry.pending) entries.delete(key);
    }
  }

  function peekEntry(key: string, accept?: (value: Value) => boolean, { allowStale = false }: CachePeekOptions = {}) {
    if (currentScope() === null) return null;
    const entry = entries.get(key);
    if (!entry?.value) return null;
    const now = Date.now();
    if (entry.value.expiresAt + staleMs <= now || (accept && !accept(entry.value.data))) {
      if (!entry.pending) entries.delete(key);
      return null;
    }
    return allowStale || entry.value.expiresAt > now ? entry.value : null;
  }

  function peek(key: string, accept?: (value: Value) => boolean, options?: CachePeekOptions) {
    const value = peekEntry(key, accept, options);
    return value ? copy(value.data) : null;
  }

  function inspect<Result extends CacheMetadata>(key: string, select: (value: Readonly<Value>) => Result | null,
    accept?: (value: Value) => boolean, options?: CachePeekOptions) {
    const value = peekEntry(key, accept, options);
    return value ? select(value.data) : null;
  }

  function set(key: string, value: Value, ttlMs = defaultTtl) {
    if (currentScope() === null) return;
    entries.set(key, { value: { data: copy(value), expiresAt: Date.now() + ttlMs } });
    trim();
  }

  async function readPending(pending: Promise<Value>, version: number): Promise<Value> {
    let value: Value;
    try {
      value = await pending;
    } finally {
      assertScope(version);
    }
    return copy(value);
  }

  function joinPending(key: string): Promise<Value> | null {
    if (currentScope() === null) return null;
    const pending = entries.get(key)?.pending;
    return pending ? readPending(pending, scopeVersion) : null;
  }

  async function read(key: string, load: () => Promise<Value>, options: CacheReadOptions<Value> = {}): Promise<Value> {
    const enabled = currentScope() !== null;
    const version = scopeVersion;
    if (!enabled) {
      const value = await load();
      assertScope(version);
      return value;
    }
    const pending = entries.get(key)?.pending;
    if (pending) return readPending(pending, version);
    const cached = options.force ? null : peek(key, options.accept);
    if (cached !== null) return cached;

    const previous = entries.get(key)?.value;
    const entry: Entry<Value> = previous && previous.expiresAt + staleMs > Date.now()
      ? { value: previous } : {};
    const request = Promise.resolve().then(() => {
      assertScope(version);
      return load();
    }).then(value => {
      assertScope(version);
      // Una invalidación durante la lectura solo permite publicar el resultado vigente.
      if (entries.get(key) !== entry) return read(key, load, { ...options, force: false });
      if (!options.accept || options.accept(value)) {
        entry.value = { data: copy(value), expiresAt: Date.now() + (options.ttlMs ?? defaultTtl) };
      }
      return value;
    }).finally(() => {
      entry.pending = undefined;
      if (entries.get(key) === entry && !entry.value) entries.delete(key);
      trim();
    });
    entry.pending = request;
    entries.set(key, entry);
    trim();
    const value = await request;
    assertScope(version);
    return copy(value);
  }

  return {
    peek, inspect, joinPending, read, set,
    delete: key => { entries.delete(key); },
    invalidate(prefix = '') {
      if (!prefix) { entries.clear(); return; }
      for (const key of entries.keys()) if (key.startsWith(prefix)) entries.delete(key);
    },
  };
}
