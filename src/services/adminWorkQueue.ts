export interface WorkCommand {
  keys: string[];
  after?: string[];
}

export interface WorkEntry<Command, Receipt, Preparation> {
  id: string;
  command: Command;
  createdAt: number;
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
}) {
  type Entry = WorkEntry<Command, Receipt, Preparation>;
  const listeners = new Set<() => void>();
  const empty: readonly Entry[] = [];
  let entries: readonly Entry[] = empty;
  let session: WorkSession | null = null;
  let ready: Promise<void> = Promise.resolve();
  let accepting: Promise<unknown> = Promise.resolve();
  let lastCreatedAt = 0;
  const active = new Set<string>();

  function publish(next: readonly Entry[]) {
    entries = next;
    for (const listener of listeners) listener();
  }

  function replace(entry: Entry) {
    publish(entries.map(previous => previous.id === entry.id ? entry : previous));
  }

  function syncSession() {
    const current = dependencies.session();
    if (current?.stamp === session?.stamp) return;
    session = current;
    active.clear();
    publish(empty);
    if (!current) return;
    ready = dependencies.store.read(current.account).then(stored => {
      if (session !== current) return;
      const sorted = stored.sort((a, b) => a.createdAt - b.createdAt);
      lastCreatedAt = sorted.at(-1)?.createdAt ?? 0;
      publish(sorted);
      pump();
    });
    // Enqueue awaits this promise and can report a storage failure.
    void ready.catch(() => {});
  }

  async function process(entry: Entry, current: WorkSession) {
    const { store, exclusive, execute, retryable } = dependencies;
    let latest = entry;
    const assertSession = () => {
      if (dependencies.session()?.stamp !== current.stamp) throw new Error('La sesión administrativa cambió.');
    };
    const run = async () => {
      assertSession();
      const stored = await store.get(current.account, entry.id);
      if (!stored) throw new Error('No se encontró el cambio pendiente en este navegador.');
      latest = stored;
      if (stored.status !== 'pending') {
        if (session === current) replace(stored);
        return;
      }
      let attempt = 0;
      for (;;) {
        assertSession();
        try {
          if (entry.command.after?.some(id => !entries.some(item => item.id === id && item.status === 'confirmed'))) {
            throw new Error('Un cambio anterior quedó sin guardar. Revisá ese cambio antes de reintentar.');
          }
          const receipt = await execute(latest, {
            assertSession,
            previous: id => entries.find(item => item.id === id)?.receipt,
            stage: async preparation => {
              const staged = { ...latest, preparation };
              await store.put(current.account, staged);
              latest = staged;
            },
          });
          const completion: Entry = { ...latest, status: 'confirmed', receipt, preparation: undefined, error: undefined, uncertain: undefined };
          const confirmed = dependencies.compactConfirmed?.(completion) ?? completion;
          // El recibo ya fue confirmado por el servidor. Si se pierde esta
          // copia local, el mismo identificador permite recuperarlo al volver.
          await store.put(current.account, confirmed).catch(() => {});
          if (session === current) replace(confirmed);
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
          const failed: Entry = { ...latest, status: 'failed', preparation: uncertain ? latest.preparation : undefined, error: message, uncertain };
          await store.put(current.account, failed);
          if (session === current) replace(failed);
          return;
        }
      }
    };
    try {
      if (exclusive) await exclusive(`centronea-work:${entry.id}`, run);
      else await run();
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
        lastCreatedAt = Math.max(Date.now(), lastCreatedAt + 1);
        const entry: Entry = { id: dependencies.newId(), command, createdAt: lastCreatedAt, status: 'pending' };
        await dependencies.store.put(current.account, entry);
        if (session !== current) throw new Error('La sesión administrativa cambió.');
        publish([...entries, entry]);
        pump();
        return entry.id;
      });
      accepting = result.catch(() => {});
      return result;
    },
    async retry(id: string) {
      const current = session;
      const failed = entries.find(item => item.id === id && item.status === 'failed');
      if (!current || !failed) return;
      const next: Entry = { ...failed, status: 'pending', error: undefined };
      await dependencies.store.put(current.account, next);
      if (session !== current) return;
      replace(next);
      pump();
    },
    async discard(id: string) {
      const current = session;
      if (!current || !entries.some(item => item.id === id && item.status === 'failed')) return;
      await dependencies.store.remove(current.account, id);
      if (session === current) publish(entries.filter(item => item.id !== id));
    },
    async forgetConfirmed(ids: string[]) {
      const current = session;
      if (!current) return;
      const used = new Set(entries.filter(item => item.status !== 'confirmed').flatMap(item => item.command.after ?? []));
      const removable = entries.filter(item => item.status === 'confirmed' && ids.includes(item.id) && !used.has(item.id));
      if (!removable.length) return;
      await Promise.all(removable.map(item => dependencies.store.remove(current.account, item.id)));
      const removed = new Set(removable.map(item => item.id));
      if (session === current) publish(entries.filter(item => !removed.has(item.id)));
    },
  };
}
