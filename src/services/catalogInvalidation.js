import {
  clearCatalogSnapshot, clearAutoDetailCache, saveCatalogVersion,
  getStoredCatalogVersion, CATALOG_CHANGED_EVENT,
} from '../lib/catalogCache.js';
import { clearCatalogQueryCache, clearPhotosCache } from './catalogService.js';

// Vaciar primero: los suscriptores nunca deben reconsultar la memoria anterior.
export function invalidateCatalogCaches(version, { snapshot = true } = {}) {
  if (snapshot) clearCatalogSnapshot();
  clearCatalogQueryCache();
  clearAutoDetailCache();
  clearPhotosCache();
  saveCatalogVersion(version, { notify: false });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CATALOG_CHANGED_EVENT, {
      detail: { version: getStoredCatalogVersion(), invalidated: true },
    }));
  }
}
