import type { CarState } from '../../shared/vehiclePublication.js';
import type { AssignOwnerBody, MutationReceipt, ReplacePhotoBody, ReplacePhotoReceipt, TrashTarget } from '../../shared/vehicleCommands.js';
import type { AutoCatalogItem } from '../types/domain.js';
import type { VehicleId } from '../types/catalog.js';
import { existingPhotoDraftId, type EditableVehiclePhoto, type UploadPhotoFile } from '../types/vehiclePhotos.js';
import type { CarFormValues } from '../lib/carFormState.js';
import type { WorkCommand, WorkEntry, WorkExecution } from './adminWorkQueue.js';
import type { PhotoEdit, PreparedCarWrite, SaveCarInput } from '../types/vehicleWrites.js';

export interface VehicleFormSubmission extends SaveCarInput {
  values: CarFormValues;
  existingPhotos: EditableVehiclePhoto[];
  removedPhotos: EditableVehiclePhoto[];
  newFiles: UploadPhotoFile[];
}

type StoredFile = Pick<UploadPhotoFile, 'id' | 'history'> & { file: File };
export type VehicleDraft = Omit<VehicleFormSubmission, 'newFiles' | 'operation' | 'onProgress' | 'assertSession' | 'creation'> & {
  newFiles: StoredFile[];
};
export function toVehicleDraft(input: VehicleFormSubmission): VehicleDraft {
  return { id: input.id, expectedRevision: input.expectedRevision, values: input.values,
    existingPhotos: input.existingPhotos, removedPhotos: input.removedPhotos,
    newFiles: input.newFiles.map(file => ({ file, id: file.id, history: file.history })) };
}
export function fromVehicleDraft(draft: VehicleDraft): VehicleFormSubmission {
  return { ...draft, newFiles: draft.newFiles.map(({ file, id, history }) => {
    const copy = new File([file], file.name, { type: file.type, lastModified: file.lastModified });
    return Object.assign(copy, { id, history });
  }) };
}

export const vehicleKey = (id: VehicleId) => `vehicle:${id}`;
export const rateKey = 'config:usd_to_ars_rate';
export type VehicleMove = 'trash' | 'restore' | 'sell' | 'unsell' | 'permanent-delete';

export type AdminPhotoCommand =
  | { kind: 'crop'; photo: Omit<PhotoEdit, 'file'> & { file?: File }; source?: string }
  | { kind: 'restore-photo'; photo: ReplacePhotoBody & { id: VehicleId }; source?: string };

export type AdminCommand = WorkCommand & (
  | AdminPhotoCommand
  | { kind: 'save'; draft: VehicleDraft; vehicleId: string; base?: AutoCatalogItem; crops?: { id: string; index: number; restored?: boolean }[] }
  | { kind: 'move'; auto: AutoCatalogItem; action: VehicleMove; condition?: CarState; trashSource?: string }
  | { kind: 'assign-owner'; id: VehicleId; owner: AssignOwnerBody['propietario']; entity: string }
  | { kind: 'empty-trash'; targets: (TrashTarget & { source?: string })[] }
  | { kind: 'rate'; value: number; revision?: string; source?: string }
);

export interface AdminReceipt extends MutationReceipt {
  fotos?: string[];
  photoHistory?: ReplacePhotoReceipt['photoHistory'];
  value?: number;
  revision?: string;
  deletedAt?: string;
  sold_at?: string | null;
  estado?: string | null;
}
export type AdminPreparation = { kind: 'vehicle'; write?: PreparedCarWrite; uploads?: Record<number, string> } | { kind: 'photo'; url: string };
export type AdminWorkEntry = WorkEntry<AdminCommand, AdminReceipt, AdminPreparation>;
type Controls = WorkExecution<AdminReceipt, AdminPreparation>;

export function createAdminCommandExecutor(dependencies: {
  save(input: SaveCarInput): Promise<AdminReceipt>;
  crop(photo: PhotoEdit, assertSession: () => void, operation: {
    id: string; url?: string; stage(url: string): Promise<void>;
  }): Promise<AdminReceipt>;
  restorePhoto(photo: ReplacePhotoBody & { id: VehicleId }, assertSession: () => void, operationId: string): Promise<AdminReceipt>;
  assignOwner(id: VehicleId, owner: AssignOwnerBody['propietario'], entity: string, operationId: string): Promise<AdminReceipt>;
  moves: Record<VehicleMove, (reference: { id: VehicleId; republishCondition?: CarState; deletedAt?: string }, operationId: string) => Promise<AdminReceipt>>;
  emptyTrash(operationId: string, targets: TrashTarget[]): Promise<AdminReceipt>;
  rate(value: number, revision: string | undefined, id: string): Promise<AdminReceipt>;
}) {
  return async ({ id, command, preparation }: AdminWorkEntry, controls: Controls): Promise<AdminReceipt> => {
    controls.assertSession();
    switch (command.kind) {
      case 'crop':
      case 'restore-photo': {
        const originalUrl = command.source ? controls.previous(command.source)?.fotos?.[command.photo.index] : command.photo.originalUrl;
        if (!originalUrl) throw new Error('No se pudo identificar la versión anterior de la foto.');
        if (command.kind === 'restore-photo') return dependencies.restorePhoto({ ...command.photo, originalUrl }, controls.assertSession, id);
        if (!command.photo.file) throw new Error('No se encontró el archivo del recorte.');
        return dependencies.crop({ ...command.photo, file: command.photo.file, originalUrl }, controls.assertSession, {
          id, url: preparation?.kind === 'photo' ? preparation.url : undefined,
          stage: url => controls.stage({ kind: 'photo', url }),
        });
      }
      case 'save': {
        const draft = fromVehicleDraft(command.draft);
        const base = [...(command.base?.fotos ?? [])];
        const slotIds = base.map(existingPhotoDraftId);
        for (const { id: cropId, index, restored } of command.crops ?? []) {
          const crop = controls.previous(cropId);
          const revision = draft.expectedRevision;
          if (!crop?.editRevision || !crop.fotos || typeof revision !== 'string' || !revision.startsWith('edit:') ||
              BigInt(crop.editRevision) !== BigInt(revision.slice(5)) + 1n) {
            throw new Error('La galería cambió. Revisá la ficha antes de volver a guardar.');
          }
          draft.existingPhotos = draft.existingPhotos.map(photo => {
            const url = crop.fotos?.[index];
            if (photo.id !== slotIds[index] || !url || url === photo.url) return photo;
            if (restored && (photo.pendingFile || photo.url !== base[index])) {
              throw new Error('Se restableció una foto que editaste en la ficha. Revisá la galería antes de volver a guardar.');
            }
            const savedAt = new Date().toISOString();
            if (photo.pendingFile) return { ...photo, history: [...photo.history, { url, savedAt }] };
            if (photo.url !== base[index]) return photo;
            return { ...photo, url, history: crop.photoHistory ?? (restored ? [] : [...photo.history, { url: photo.url, savedAt }]) };
          });
          base[index] = crop.fotos[index];
          draft.expectedRevision = `edit:${crop.editRevision}`;
        }
        let prepared = preparation?.kind === 'vehicle' ? preparation.write : undefined;
        let uploads = preparation?.kind === 'vehicle' ? preparation.uploads : undefined;
        const result = await dependencies.save({
          ...draft, assertSession: controls.assertSession,
          operation: {
            id, vehicleId: draft.id == null ? command.vehicleId : undefined,
            prepared,
            uploads,
            stageUpload: async (index, url) => {
              uploads = { ...uploads, [index]: url };
              await controls.stage({ kind: 'vehicle', uploads });
            },
            stage: async write => {
              await controls.stage({ kind: 'vehicle', write });
              prepared = write;
            },
          },
        });
        return { ...result, fotos: prepared?.payload.fotos };
      }
      case 'move': {
        const deletedAt = command.trashSource ? controls.previous(command.trashSource)?.deletedAt : command.auto.deleted_at;
        return dependencies.moves[command.action]({ id: command.auto.id, republishCondition: command.condition, deletedAt: deletedAt ?? undefined }, id);
      }
      case 'assign-owner':
        return dependencies.assignOwner(command.id, command.owner, command.entity, id);
      case 'empty-trash':
        return dependencies.emptyTrash(id, command.targets.map(target => {
          const date = target.source ? controls.previous(target.source)?.deletedAt : target.deleted_at;
          if (!date) throw new Error('No se pudo confirmar qué vehículos estaban en la papelera.');
          return { id: target.id, deleted_at: date };
        }));
      case 'rate': {
        const revision = command.source ? controls.previous(command.source)?.revision : command.revision;
        return dependencies.rate(command.value, revision, id);
      }
    }
  };
}
