import { useSyncExternalStore } from 'react';
import type { AdminWorkEntry } from '../services/adminCommands.js';
import { adminWork } from '../services/adminWork.js';

const empty: readonly AdminWorkEntry[] = [];
export function useAdminWork() {
  return useSyncExternalStore(adminWork.subscribe, adminWork.snapshot, () => empty);
}

export function usePendingExchangeRate() {
  const entry = useAdminWork().findLast(item => item.status === 'pending' && item.command.kind === 'rate');
  return entry?.command.kind === 'rate' ? entry.command.value : undefined;
}
