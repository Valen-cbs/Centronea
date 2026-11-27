import {
  clearCatalogSnapshot, clearAutoDetailCache, retainCatalogSnapshotAfterEdit, saveCatalogVersion,
  getStoredCatalogVersion, CATALOG_CHANGED_EVENT,
  CATALOG_PRICING_VERSION_STORAGE_KEY,
} from '../lib/catalogCache.js';
import { clearCatalogQueryCache, clearPhotosCache } from './catalogService.js';
import { invalidateAdminData } from './adminDataCache.js';
import type { CatalogVersion, PublicVehicleRow, VehicleId } from '../types/catalog.js';

// Actualizar primero: los suscriptores se revalidan después de aplicar la escritura.
export function invalidateCatalogCaches(version?: CatalogVersion | null, {
  snapshot = true, pricingOnly = false, vehicleId = null, edit,
}: { snapshot?: boolean; pricingOnly?: boolean; vehicleId?: VehicleId | null; edit?: { entry?: PublicVehicleRow } } = {}) {
  if (edit) retainCatalogSnapshotAfterEdit(version, edit.entry);
  else if (snapshot && !pricingOnly) clearCatalogSnapshot();
  clearCatalogQueryCache({ invalidatePending: snapshot });
  if (!pricingOnly) {
    clearAutoDetailCache(vehicleId, { keepUnavailable: !snapshot });
    clearPhotosCache(vehicleId, false);
    invalidateAdminData(vehicleId == null ? 'detail:' : `detail:${vehicleId}`);
    invalidateAdminData('inventory:');
    invalidateAdminData('analytics:day:');
  }
  if (pricingOnly && version != null && typeof window !== 'undefined') {
    try { window.localStorage.setItem(CATALOG_PRICING_VERSION_STORAGE_KEY, String(version)); } catch {}
  }
  saveCatalogVersion(version, { notify: false });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CATALOG_CHANGED_EVENT, {
      detail: { version: getStoredCatalogVersion(), invalidated: true,
        ...(pricingOnly ? { pricingOnly: true } : {}), ...(vehicleId != null ? { vehicleId } : {}) },
    }));
  }
}
