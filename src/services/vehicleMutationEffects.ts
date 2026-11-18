import { invalidateCatalogCaches } from './catalogInvalidation.js';
import { clearEditableImageCache } from './editableImageCache.js';

export function invalidateVehicleMutationCaches(version: string | null | undefined) {
  clearEditableImageCache();
  invalidateCatalogCaches(version);
}
