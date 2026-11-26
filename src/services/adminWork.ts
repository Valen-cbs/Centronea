import { UnconfirmedVehicleWrite } from './vehicleMutationEffects.js';
import { getAdminSession } from '../lib/adminAuth.js';
import { adminOperationId } from '../lib/adminOperationId.js';
import { ApiError } from '../lib/apiClient.js';
import { createWorkQueue, type WorkObserver, type WorkWriter } from './adminWorkQueue.js';
import { createBrowserWorkStore } from './adminWorkStore.js';
import { executeAdminCommand } from './adminCommandAdapters.js';
import type { AdminCommand, AdminWorkEntry } from './adminCommands.js';

type AdminWork = WorkWriter<AdminCommand> & WorkObserver<AdminWorkEntry> & {
  syncSession(): void;
  forgetConfirmed(ids: string[]): Promise<void>;
};

export const adminWork: AdminWork = createWorkQueue({
  store: createBrowserWorkStore<AdminWorkEntry>(),
  execute: executeAdminCommand,
  newId: adminOperationId,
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
  retryable: error => error instanceof UnconfirmedVehicleWrite || error instanceof TypeError || (error instanceof ApiError && (error.status >= 500 || [408, 425, 429].includes(error.status))),
});

if (typeof window !== 'undefined') {
  window.addEventListener('centronea_admin_auth', adminWork.syncSession);
  adminWork.syncSession();
}
