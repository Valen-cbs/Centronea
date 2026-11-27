import type { WorkStore } from './adminWorkQueue.js';

export const ADMIN_WORK_STORAGE_SIGNAL = 'centronea_admin_work_changed';

function signalChange() {
  try { window.localStorage.setItem(ADMIN_WORK_STORAGE_SIGNAL, `${Date.now()}-${Math.random()}`); } catch {}
}

export function createBrowserWorkStore<Entry extends { id: string }>(): WorkStore<Entry> {
  const memory = new Map<string, Map<string, Entry>>();
  let connection: Promise<IDBDatabase> | undefined;

  function open() {
    if (connection) return connection;
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('centronea-admin-work', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('work', { keyPath: ['account', 'id'] }).createIndex('account', 'account');
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    }).catch(error => {
      connection = undefined;
      throw error;
    });
    return connection;
  }

  async function request<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('work', mode);
      const operation = run(transaction.objectStore('work'));
      transaction.oncomplete = () => resolve(operation.result);
      transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo guardar el cambio en este navegador.'));
    });
  }

  function memoryFor(account: string) {
    const entries = memory.get(account) ?? new Map<string, Entry>();
    memory.set(account, entries);
    return entries;
  }

  return {
    async read(account) {
      if (typeof indexedDB === 'undefined') return [...memoryFor(account).values()];
      const rows: { entry: Entry }[] = await request('readonly', store => store.index('account').getAll(account));
      return rows.map(row => row.entry);
    },
    async get(account, id) {
      if (typeof indexedDB === 'undefined') return memoryFor(account).get(id);
      const row: { entry: Entry } | undefined = await request('readonly', store => store.get([account, id]));
      return row?.entry;
    },
    async put(account, entry) {
      if (typeof indexedDB === 'undefined') memoryFor(account).set(entry.id, entry);
      else {
        await request('readwrite', store => store.put({ account, id: entry.id, entry }));
        signalChange();
      }
    },
    async remove(account, id) {
      if (typeof indexedDB === 'undefined') memoryFor(account).delete(id);
      else {
        await request('readwrite', store => store.delete([account, id]));
        signalChange();
      }
    },
  };
}
