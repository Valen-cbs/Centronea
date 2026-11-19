export type VehiclePhotoRevision = { url?: string; file?: File; savedAt: string };

type LocalPhotoRevision = VehiclePhotoRevision & { file: File };

export type UploadPhotoFile = File & {
  id?: string;
  preview?: string;
  history?: LocalPhotoRevision[];
};

export interface EditableVehiclePhoto {
  id: string;
  url?: string;
  history: VehiclePhotoRevision[];
  pendingFile?: File;
  databaseId?: string | number;
}
