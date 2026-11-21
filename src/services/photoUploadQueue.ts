export type PhotoUploadProgress = { phase: 'preparing-photos' | 'uploading-photos'; completed: number; total: number };

interface PhotoUploadSteps<FileInput, PreparedPhoto, Target> {
  prepare(file: FileInput): Promise<PreparedPhoto>;
  send(photo: PreparedPhoto, target: Target): Promise<string>;
  compensate(urls: string[], target: Target): Promise<void>;
}

export function createPhotoUploadQueue<FileInput, PreparedPhoto, Target>(
  steps: PhotoUploadSteps<FileInput, PreparedPhoto, Target>,
) {
  return async function upload(
    files: readonly FileInput[], target: Target, onProgress?: (progress: PhotoUploadProgress) => void,
  ): Promise<string[]> {
    const urls: string[] = [];
    const total = files.length;
    let next = 0;
    let completed = 0;
    let preparedCount = 0;
    let failure: { reason: unknown } | undefined;

    async function uploadNext() {
      while (!failure && next < total) {
        const index = next++;
        try {
          const prepared = await steps.prepare(files[index]);
          if (failure) return;
          preparedCount += 1;
          onProgress?.({ phase: 'preparing-photos', completed: preparedCount, total });
          if (preparedCount === total) onProgress?.({ phase: 'uploading-photos', completed, total });
          urls[index] = await steps.send(prepared, target);
          completed += 1;
          if (!failure && preparedCount === total) onProgress?.({ phase: 'uploading-photos', completed, total });
        } catch (reason) {
          failure ??= { reason };
        }
      }
    }

    if (total > 0) onProgress?.({ phase: 'preparing-photos', completed: 0, total });
    // Una foto lenta ocupa sólo su turno. Las respuestas conservan el orden original.
    await Promise.all(Array.from({ length: Math.min(3, total) }, () => uploadNext()));
    if (failure) {
      const { reason } = failure;
      try { await steps.compensate(urls.filter(Boolean), target); } catch {
        if (reason instanceof Error) reason.message += ' Quedaron fotos pendientes de limpieza.';
      }
      throw reason;
    }
    return urls;
  };
}
