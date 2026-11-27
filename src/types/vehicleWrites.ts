import type { z } from 'zod';
import type { carWriteSchema } from '../../shared/carSchemas.js';
import type { VehicleId, VehicleRevision } from './catalog.js';
import type { EditableVehiclePhoto, UploadPhotoFile } from './vehiclePhotos.js';
import type { PhotoUploadProgress } from '../services/photoUploadQueue.js';
import type { ReplacePhotoBody } from '../../shared/vehicleCommands.js';

type PendingPhoto = Partial<Pick<EditableVehiclePhoto, 'url' | 'history' | 'pendingFile'>>;
export type PhotoEdit = Pick<ReplacePhotoBody, 'index' | 'originalUrl'> & { id: VehicleId; file: File };

export type CarPayload = z.output<typeof carWriteSchema>;

export interface VehicleCreationAttempt {
  pending?: {
    id: string;
    files: UploadPhotoFile[];
    fields: string;
    payload: CarPayload;
    uploadedUrls: string[];
  };
}

export interface PreparedCarWrite {
  payload: CarPayload;
  uploadedUrls: string[];
}

export interface VehicleWriteOperation {
  id: string;
  vehicleId?: string;
  prepared?: PreparedCarWrite;
  uploads?: Readonly<Record<number, string>>;
  stageUpload?(index: number, url: string): Promise<void>;
  stage(prepared: PreparedCarWrite): Promise<void>;
}

export interface SaveCarInput {
  operation?: VehicleWriteOperation;
  id?: VehicleId | null;
  expectedRevision?: VehicleRevision | null;
  creation?: VehicleCreationAttempt;
  values: object;
  existingPhotos?: (string | PendingPhoto)[];
  newFiles?: UploadPhotoFile[];
  onProgress?: (progress: VehicleSaveProgress) => void;
  assertSession?: () => void;
}

export type VehicleSaveProgress = PhotoUploadProgress | { phase: 'saving-vehicle' };
