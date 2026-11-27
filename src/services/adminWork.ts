import { isRetryableAdminWrite } from './vehicleMutationEffects.js';
import { getAdminSession } from '../lib/adminAuth.js';
import { adminOperationId } from '../lib/adminOperationId.js';
import { createWorkQueue, type WorkObserver, type WorkWriter } from './adminWorkQueue.js';
import { ADMIN_WORK_STORAGE_SIGNAL, createBrowserWorkStore } from './adminWorkStore.js';
import { executeAdminCommand } from './adminCommandAdapters.js';
import type { AdminCommand, AdminPreparation, AdminReceipt, AdminWorkEntry } from './adminCommands.js';
import { ADMIN_OPERATION_LIFETIME_MS } from '../../shared/adminOperationLifetime.js';
import { recordAdminOperation } from '../lib/adminTiming.js';

type AdminWork = WorkWriter<AdminCommand> & WorkObserver<AdminWorkEntry> & {
  syncSession(): void;
  forgetConfirmed(ids: string[]): Promise<void>;
  refresh(): Promise<void>;
};

const queue = createWorkQueue<AdminCommand, AdminReceipt, AdminPreparation>({
  store: createBrowserWorkStore<AdminWorkEntry>(),
  execute: executeAdminCommand,
  newId: adminOperationId,
  retentionMs: ADMIN_OPERATION_LIFETIME_MS,
  onConfirmed(entry) {
    recordAdminOperation('queue-confirm', Math.max(0, entry.createdAt - performance.timeOrigin), Date.now() - entry.createdAt);
  },
  compactConfirmed(entry) {
    const { command } = entry;
    if (command.kind === 'crop') return { ...entry, command: { ...command, photo: { ...command.photo, file: undefined } } };
    if (command.kind === 'save') return { ...entry, command: { ...command,
      draft: { ...command.draft, newFiles: [], existingPhotos: [], removedPhotos: [] } } };
    return entry;
  },
  session() {
    const session = getAdminSession();
    if (!session) return null;
    return { account: session.username ?? session.loggedAt ?? 'admin', stamp: JSON.stringify([session.token, session.loggedAt]) };
  },
  exclusive: (key, run) => typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request(key, run)
    : run(),
  retryable: isRetryableAdminWrite,
});

export const adminWork: AdminWork = {
  ...queue,
  async enqueue(command) {
    const start = performance.now();
    const id = await queue.enqueue(command);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => recordAdminOperation('queue-visible', start));
    return id;
  },
};

if (typeof window !== 'undefined') {
  window.addEventListener('centronea_admin_auth', adminWork.syncSession);
  const refreshWork = () => {
    adminWork.syncSession();
    void adminWork.refresh().catch(() => {});
  };
  let refreshSignal: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener('storage', event => {
    if (event.key !== ADMIN_WORK_STORAGE_SIGNAL) return;
    clearTimeout(refreshSignal);
    refreshSignal = setTimeout(refreshWork, 30);
  });
  window.addEventListener('focus', refreshWork);
  adminWork.syncSession();
}
