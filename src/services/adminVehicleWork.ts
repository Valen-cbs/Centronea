import { getAdminSession } from '../lib/adminAuth.js';
import type { CarFormValues } from '../lib/carFormState.js';
import type { VehicleId } from '../types/catalog.js';
import type { EditableVehiclePhoto, UploadPhotoFile } from '../types/vehiclePhotos.js';
import type { SaveCarInput, VehicleSaveProgress } from './carService.js';
import type { PhotoEdit } from './vehicleCommands.js';

export interface VehicleFormSubmission extends SaveCarInput {
  values: CarFormValues;
  existingPhotos: EditableVehiclePhoto[];
  removedPhotos: EditableVehiclePhoto[];
  newFiles: UploadPhotoFile[];
}

type VehicleWork =
  | { kind: 'form'; draft: VehicleFormSubmission }
  | { kind: 'crop'; photo: PhotoEdit };
type WorkState =
  | { status: 'pending'; work: VehicleWork; progress?: VehicleSaveProgress }
  | { status: 'failed'; work: VehicleWork; error: string };
type VehicleWorkKey = string;
interface WorkControls {
  assertSession(): void;
  reportProgress(progress: VehicleSaveProgress): void;
}

export class VehicleSessionChanged extends Error {}
export const vehicleWorkKey = (id?: VehicleId | null): VehicleWorkKey => id == null ? 'new' : `vehicle:${id}`;

/** Una escritura por ficha. El control de sesión se verifica en cada envío. */
export function createAdminVehicleWork(getScope: () => string | null) {
  const entries = new Map<VehicleWorkKey, WorkState>();
  const listeners = new Set<() => void>();
  let scope = getScope();
  let generation = 0;

  const emit = () => { for (const listener of listeners) listener(); };
  function checkScope() {
    const next = getScope();
    if (next === scope) return;
    scope = next;
    generation++;
    entries.clear();
  }
  function clear() {
    scope = getScope();
    generation++;
    entries.clear();
    emit();
  }
  function hasPending() {
    checkScope();
    return [...entries.values()].some(entry => entry.status === 'pending');
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    get(key: VehicleWorkKey): WorkState | undefined {
      checkScope();
      return entries.get(key);
    },
    hasPending, clear,
    discard(key: VehicleWorkKey) {
      checkScope();
      if (entries.get(key)?.status !== 'failed') return;
      entries.delete(key);
      emit();
    },
    async run<Result>(key: VehicleWorkKey, work: VehicleWork, write: (controls: WorkControls) => Promise<Result>) {
      checkScope();
      if (entries.get(key)?.status === 'pending') throw new Error('Ya hay un cambio en curso para este vehículo.');
      const startedIn = generation;
      const assertSession = () => {
        checkScope();
        if (generation !== startedIn) throw new VehicleSessionChanged('La sesión administrativa cambió.');
      };
      let current: WorkState = { status: 'pending', work };
      entries.set(key, current);
      emit();
      const reportProgress = (progress: VehicleSaveProgress) => {
        if (entries.get(key) !== current) return;
        current = { status: 'pending', work, progress };
        entries.set(key, current);
        emit();
      };

      try {
        const result = await write({ assertSession, reportProgress });
        assertSession();
        entries.delete(key);
        return result;
      } catch (error) {
        assertSession();
        entries.delete(key);
        const message = (error instanceof Error && error.message) || 'No se pudo guardar el cambio.';
        entries.set(key, { status: 'failed', work, error: message });
        // Acotar archivos retenidos si se abandona una serie de operaciones fallidas.
        const failed = [...entries].filter(([, entry]) => entry.status === 'failed');
        if (failed.length > 5) entries.delete(failed[0][0]);
        throw error;
      } finally {
        emit();
      }
    },
  };
}

export const adminVehicleWork = createAdminVehicleWork(() => {
  const session = getAdminSession();
  return session ? JSON.stringify([session.token, session.loggedAt]) : null;
});

if (typeof window !== 'undefined') {
  window.addEventListener('centronea_admin_auth', adminVehicleWork.clear);
  const warn = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = '';
  };
  adminVehicleWork.subscribe(() => {
    window.removeEventListener('beforeunload', warn);
    if (adminVehicleWork.hasPending()) window.addEventListener('beforeunload', warn);
  });
}
