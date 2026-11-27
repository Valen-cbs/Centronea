export interface WorkCommand {
  keys: string[];
  after?: string[];
}

export interface WorkEntry<Command, Receipt, Preparation> {
  id: string;
  command: Command;
  createdAt: number;
  updatedAt?: number;
  status: 'pending' | 'confirmed' | 'failed';
  preparation?: Preparation;
  receipt?: Receipt;
  error?: string;
  uncertain?: boolean;
}

export interface WorkStore<Entry> {
  read(account: string): Promise<Entry[]>;
  get(account: string, id: string): Promise<Entry | undefined>;
  put(account: string, entry: Entry): Promise<void>;
  remove(account: string, id: string): Promise<void>;
}

export interface WorkExecution<Receipt, Preparation> {
  assertSession(): void;
  previous(id: string): Receipt | undefined;
  stage(preparation: Preparation): Promise<void>;
}

export interface WorkWriter<Command> {
  enqueue(command: Command): Promise<string>;
  retry(id: string): Promise<void>;
  discard(id: string): Promise<void>;
}

export interface WorkObserver<Entry> {
  snapshot(): readonly Entry[];
  subscribe(listener: () => void): () => void;
}

export interface WorkSession {
  account: string;
  stamp: string;
}

export function createWorkQueue<Command extends WorkCommand, Receipt, Preparation>(dependencies: {
  session(): WorkSession | null;
  store: WorkStore<WorkEntry<Command, Receipt, Preparation>>;
  execute(entry: WorkEntry<Command, Receipt, Preparation>, controls: WorkExecution<Receipt, Preparation>): Promise<Receipt>;
  exclusive?<T>(key: string, run: () => Promise<T>): Promise<T>;
  retryable(error: unknown): boolean;
  newId(): string;
  compactConfirmed?(entry: WorkEntry<Command, Receipt, Preparation>): WorkEntry<Command, Receipt, Preparation>;
  retentionMs?: number;
  onConfirmed?(entry: WorkEntry<Command, Receipt, Preparation>): void;
}) {
  type Entry = WorkEntry<Command, Receipt, Preparation>;
  const listeners = new Set<() => void>();
  const empty: readonly Entry[] = [];
  let entries: readonly Entry[] = empty;
  let session: WorkSession | null = null;
  let ready: Promise<void> = Promise.resolve();
  let accepting: Promise<unknown> = Promise.resolve();
  let lastCreatedAt = 0;
  let generation = 0;
  const active = new Set<string>();

  function publish(next: readonly Entry[]) {
    generation++;
    entries = next;
    for (const listener of listeners) listener();
  }

  function replace(entry: Entry) {
    publish(entries.map(previous => previous.id === entry.id ? entry : previous));
  }

  const compare = (a: Entry, b: Entry) => a.createdAt - b.createdAt || a.id.localeCompare(b.id);
  const blocking = (entry: Entry) => entry.status === 'pending' || entry.status === 'failed' && entry.uncertain;
  const lock = <Result>(key: string, run: () => Promise<Result>) => dependencies.exclusive?.(key, run) ?? run();
  const sequenceKey = (account: string) => `centronea-work-sequence:${account}`;
  const operationKey = (id: string) => `centronea-work:${id}`;
  function resourceLocks<Result>(keys: string[], index: number, run: () => Promise<Result>): Promise<Result> {
    return index === keys.length ? run() : lock(`centronea-work-resource:${keys[index]}`, () => resourceLocks(keys, index + 1, run));
  }

  function reconcile(stored: Entry[], readAt: number) {
    if (readAt !== generation) return;
    const previous = new Map(entries.map(entry => [entry.id, entry]));
    const next = stored.sort(compare).map(entry => {
      const cached = previous.get(entry.id);
      return cached && cached.status === entry.status && cached.updatedAt === entry.updatedAt ? cached : entry;
    });
    if (next.length !== entries.length || next.some((entry, index) => entry !== entries[index])) publish(next);
  }

  async function refresh() {
    const current = session;
    if (!current) return;
    while (session === current) {
      const readAt = generation;
      const stored = await dependencies.store.read(current.account);
      if (session !== current) return;
      if (readAt !== generation) continue;
      reconcile(stored, readAt);
      pump();
      return;
    }
  }

  async function prune(account: string) {
    if (!dependencies.retentionMs) return;
    const cutoff = Date.now() - dependencies.retentionMs;
    await lock(sequenceKey(account), async () => {
      const stored = await dependencies.store.read(account);
      const needed = new Set(stored.filter(entry => entry.status === 'pending' || entry.status === 'failed' && (entry.updatedAt ?? entry.createdAt) >= cutoff)
        .flatMap(entry => entry.command.after ?? []));
      const expired = (entry: Entry) => entry.status !== 'pending' && (entry.updatedAt ?? entry.createdAt) < cutoff;
      await Promise.all(stored.filter(entry => !needed.has(entry.id) && expired(entry)).map(entry =>
        lock(operationKey(entry.id), async () => {
          const latest = await dependencies.store.get(account, entry.id);
          if (latest && expired(latest)) await dependencies.store.remove(account, entry.id);
        })));
    });
  }

  function syncSession() {
    const current = dependencies.session();
    if (current?.stamp === session?.stamp) return;
    session = current;
    active.clear();
    publish(empty);
    if (!current) return;
    ready = prune(current.account).catch(() => {}).then(() => dependencies.store.read(current.account)).then(stored => {
      if (session !== current) return;
      const sorted = stored.sort(compare);
      lastCreatedAt = sorted.at(-1)?.createdAt ?? 0;
      publish(sorted);
      pump();
    });
    // Enqueue awaits this promise and can report a storage failure.
    void ready.catch(() => {});
  }

  async function process(entry: Entry, current: WorkSession) {
    const { store, execute, retryable } = dependencies;
    let latest = entry;
    const assertSession = () => {
      if (dependencies.session()?.stamp !== current.stamp) throw new Error('La sesión administrativa cambió.');
    };
    const run = async () => {
      assertSession();
      const readAt = generation;
      const observed = await store.read(current.account);
      const stored = observed.find(item => item.id === entry.id);
      assertSession();
      if (session === current) reconcile(observed, readAt);
      if (!stored) return;
      latest = stored;
      if (stored.status !== 'pending') {
        if (session === current) replace(stored);
        return;
      }
      if (observed.some(other => compare(other, stored) < 0 && blocking(other) && other.command.keys.some(key => stored.command.keys.includes(key)))) return;
      const previous = new Map(observed.map(item => [item.id, item]));
      if (stored.command.after?.some(id => previous.get(id)?.status === 'pending')) return;
      let attempt = 0;
      for (;;) {
        assertSession();
        try {
          if (dependencies.retentionMs && Date.now() - stored.createdAt > dependencies.retentionMs) {
            throw new Error('El cambio pendiente venció. Revisá la ficha y volvé a cargarlo.');
          }
          if (stored.command.after?.some(id => previous.get(id)?.status !== 'confirmed')) {
            throw new Error('Un cambio anterior quedó sin guardar. Revisá ese cambio antes de reintentar.');
          }
          let stagedWrites = Promise.resolve();
          const receipt = await execute(latest, {
            assertSession,
            previous: id => previous.get(id)?.receipt,
            stage: preparation => {
              const write = stagedWrites.then(async () => {
                const staged = { ...latest, preparation };
                await store.put(current.account, staged);
                latest = staged;
              });
              stagedWrites = write.catch(() => {});
              return write;
            },
          });
          const completion: Entry = { ...latest, updatedAt: Date.now(), status: 'confirmed', receipt, preparation: undefined, error: undefined, uncertain: undefined };
          const confirmed = dependencies.compactConfirmed?.(completion) ?? completion;
          // El recibo ya fue confirmado por el servidor. Si se pierde esta
          // copia local, el mismo identificador permite recuperarlo al volver.
          await store.put(current.account, confirmed).catch(() => {});
          if (session === current) replace(confirmed);
          dependencies.onConfirmed?.(confirmed);
          return;
        } catch (error) {
          assertSession();
          const uncertain = retryable(error);
          if (uncertain && ++attempt < 3) {
            await new Promise(resolve => setTimeout(resolve, 500 * 2 ** (attempt - 1)));
            continue;
          }
          const message = uncertain ? 'No se pudo confirmar el cambio. Podés reintentarlo.'
            : (error instanceof Error && error.message) || 'No se pudo guardar el cambio.';
          const failed: Entry = { ...latest, updatedAt: Date.now(), status: 'failed', preparation: uncertain ? latest.preparation : undefined, error: message, uncertain };
          await store.put(current.account, failed);
          if (session === current) replace(failed);
          return;
        }
      }
    };
    try {
      const keys = [...new Set(entry.command.keys)].sort();
      await resourceLocks(keys, 0, () => lock(operationKey(entry.id), run));
    } catch (error) {
      if (session === current && dependencies.session()?.stamp === current.stamp) {
        replace({ ...latest, status: 'failed', error: error instanceof Error ? error.message : 'No se pudo recuperar el trabajo.', uncertain: true });
      }
    } finally {
      if (session === current) {
        active.delete(entry.id);
        pump();
      }
    }
  }

  function pump() {
    const current = session;
    if (!current) return;
    const occupied = new Set<string>();
    for (const entry of entries) {
      if (entry.status === 'failed' && entry.uncertain) {
        entry.command.keys.forEach(key => occupied.add(key));
        continue;
      }
      if (entry.status !== 'pending') continue;
      const canStart = !entry.command.keys.some(key => occupied.has(key));
      entry.command.keys.forEach(key => occupied.add(key));
      const waiting = entry.command.after?.some(id => entries.some(previous => previous.id === id && previous.status === 'pending'));
      if (!canStart || waiting || active.has(entry.id) || active.size >= 3) continue;
      active.add(entry.id);
      void process(entry, current);
    }
  }

  return {
    syncSession,
    refresh,
    snapshot: () => entries,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    enqueue(command: Command) {
      syncSession();
      const current = session;
      const result = accepting.then(async () => {
        await ready;
        if (!current || session !== current) throw new Error('La sesión administrativa cambió.');
        const entry = await lock(sequenceKey(current.account), async () => {
          const stored = await dependencies.store.read(current.account);
          if (session !== current) throw new Error('La sesión administrativa cambió.');
          lastCreatedAt = stored.reduce((next, item) => Math.max(next, item.createdAt + 1), Math.max(Date.now(), lastCreatedAt + 1));
          const entry: Entry = { id: dependencies.newId(), command, createdAt: lastCreatedAt, status: 'pending' };
          await dependencies.store.put(current.account, entry);
          return entry;
        });
        if (session !== current) throw new Error('La sesión administrativa cambió.');
        if (!entries.some(item => item.id === entry.id)) publish([...entries, entry].sort(compare));
        pump();
        return entry.id;
      });
      accepting = result.catch(() => {});
      return result;
    },
    async retry(id: string) {
      const current = session;
      if (!current) return;
      await lock(operationKey(id), async () => {
        const failed = await dependencies.store.get(current.account, id);
        if (session !== current || failed?.status !== 'failed') return;
        const next: Entry = { ...failed, updatedAt: Date.now(), status: 'pending', error: undefined };
        await dependencies.store.put(current.account, next);
        if (session === current) replace(next);
      });
      await refresh();
    },
    async discard(id: string) {
      const current = session;
      if (!current) return;
      await lock(operationKey(id), async () => {
        const entry = await dependencies.store.get(current.account, id);
        if (session !== current || entry?.status !== 'failed') return;
        await dependencies.store.remove(current.account, id);
        if (session === current) publish(entries.filter(item => item.id !== id));
      });
      await refresh();
    },
    async forgetConfirmed(ids: string[]) {
      const current = session;
      if (!current) return;
      const removable = await lock(sequenceKey(current.account), async () => {
        const stored = await dependencies.store.read(current.account);
        const used = new Set(stored.filter(item => item.status !== 'confirmed').flatMap(item => item.command.after ?? []));
        const candidates = stored.filter(item => item.status === 'confirmed' && ids.includes(item.id) && !used.has(item.id));
        await Promise.all(candidates.map(item => dependencies.store.remove(current.account, item.id)));
        return candidates;
      });
      const removed = new Set(removable.map(item => item.id));
      if (session === current) publish(entries.filter(item => !removed.has(item.id)));
    },
  };
}
