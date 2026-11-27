import type { AdminOperation } from '../_repositories/adminOperationRepository.ts';
import type { TrashTarget } from '../../shared/vehicleCommands.ts';
import * as repository from '../_repositories/autosRepository.ts';
import type { CatalogQuery, CreateVehicle, UpdateVehicle } from '../_repositories/autosRepository.ts';
import { getCatalogRevision } from '../_repositories/configRepository.ts';
import { HttpError } from '../_lib/httpError.ts';
import { invalidateData, rememberData } from '../_lib/dataCache.ts';
import type { MeasureStage } from '../_lib/serverTiming.ts';
import * as cleanupRepository from '../_repositories/mediaCleanupRepository.ts';
import type { MediaCleanupJob } from '../_repositories/mediaCleanupRepository.ts';
import { waitUntil } from '@vercel/functions';
import { scanCarForFinancing } from './flyerAnalysisService.ts';
import { toPublicAuto as projectPublicAuto } from '../../shared/publicAuto.ts';
import { requiresRepublishCondition, type CarState } from '../../shared/vehiclePublication.ts';
import { getPhotoReferenceAliases, publishedPhotoUrl } from '../_lib/r2PhotoUrls.ts';
import type {
  AssignOwnerCommand, AssignOwnerReceipt, EmptyTrashReceipt, MutationReceipt, PermanentDeleteReceipt,
  PhotoReplacementRow, ReplacePhotoCommand, ReplacePhotoReceipt, VehicleDeleteReceipt, VehicleSaveReceipt,
} from '../../shared/vehicleCommands.ts';
export function toPublicAuto<Auto extends { fotos?: string[] | null }>(auto: Auto) {
  const publicAuto = projectPublicAuto(auto);
  return Array.isArray(auto.fotos) ? { ...publicAuto, fotos: auto.fotos.map(publishedPhotoUrl) } : publicAuto;
}

export async function getCatalog(query: CatalogQuery & { sortBy: string }, isAdmin = false) {
  const needsRate = query.sortBy.startsWith('price_') || query.minPrice !== undefined || query.maxPrice !== undefined;
  // Datos, orden, cotización y revisión pertenecen al mismo snapshot SQL y se
  // conservan juntos durante el TTL local. No estamparles configuración nueva.
  const load = async () => {
    const result = await repository.getPaginatedCatalog(query, isAdmin);
    const rate = Number(result.exchangeRate);
    const validRate = Number.isFinite(rate) && rate > 0;
    if (needsRate && !validRate) throw new HttpError(503, 'La cotización no está disponible. Reintentá en unos instantes.');
    return { ...result, exchangeRate: validRate ? rate : null };
  };
  const catalog = isAdmin ? await load()
    : await rememberData('vehicles', { type: 'catalog', query }, load, { ttlSeconds: process.env.VERCEL === '1' ? 0 : 90 });
  return isAdmin ? catalog : { ...catalog, data: catalog.data.map(toPublicAuto) };
}

export async function getAutoDetail(id: string, isAdmin = false) {
  if (isAdmin) return repository.getAutoById(id, true);
  // Una ausencia retenida por instancia ocultaría una republicación confirmada en otra instancia.
  return rememberData('vehicles', { type: 'detail', id }, () => repository.getAutoById(id),
    { ttlSeconds: row => row && process.env.VERCEL !== '1' ? 60 : 0 });
}

export const getUnassignedAutos = () => repository.getUnassignedAutos();

export async function updateAutoPhoto(id: string, data: ReplacePhotoCommand, operation?: AdminOperation): Promise<ReplacePhotoReceipt> {
  const updated = await (operation ? repository.updateAutoPhoto(id, data, operation) : repository.updateAutoPhoto(id, data));
  return confirmPhotoChange(id, updated, operation);
}

export async function restoreAutoPhoto(id: string, data: ReplacePhotoCommand, operation?: AdminOperation): Promise<ReplacePhotoReceipt> {
  return confirmPhotoChange(id, await repository.restoreAutoPhoto(id, data, operation), operation);
}

async function confirmPhotoChange(id: string, updated: PhotoReplacementRow | null, operation?: AdminOperation): Promise<ReplacePhotoReceipt> {
  if (!updated) {
    if (!await repository.getAutoById(id, true)) throw new HttpError(404, 'Vehículo no encontrado');
    throw new HttpError(409, 'La foto cambió. Cerrá la galería y volvé a intentarlo.');
  }
  invalidateData('vehicles');
  if (operation?.version) invalidateData('config');
  const version = operation?.version ?? await readCommittedCatalogVersion();
  if (!operation?.replayed) dispatchBackgroundFlyerScan(id, updated.fotos);
  return { ok: true, fotos: updated.fotos, version, ...(updated.edit_revision ? { editRevision: updated.edit_revision } : {}),
    ...(updated.photo_history ? { photoHistory: updated.photo_history } : {}) };
}

export async function assignAutoOwner(id: string, data: AssignOwnerCommand, operation?: AdminOperation): Promise<AssignOwnerReceipt> {
  const updated = await (operation ? repository.assignAutoOwner(id, data, operation) : repository.assignAutoOwner(id, data));
  if (!updated) {
    if (!await repository.getAutoById(id, true)) throw new HttpError(404, 'Vehículo no encontrado');
    throw new HttpError(409, 'Este vehículo ya tiene propietario. Actualizá los pendientes para continuar.');
  }
  invalidateData('vehicles');
  if (operation?.version) invalidateData('config');
  const version = operation?.version ?? await readCommittedCatalogVersion();
  return { ok: true, ...updated, version };
}

export async function getAutoPhotos(id: string, isAdmin = false) {
  const snapshot = await getAutoPhotoSnapshot(id, isAdmin);
  return snapshot?.fotos ?? null;
}

export async function getAutoPhotoSnapshot(id: string, isAdmin = false) {
  if (isAdmin) return repository.getAutoPhotoSnapshot(id, true);
  const snapshot = await rememberData('vehicles', { type: 'photos', id }, () => repository.getAutoPhotoSnapshot(id),
    { ttlSeconds: photos => photos && process.env.VERCEL !== '1' ? 60 : 0 });
  return snapshot ? { ...snapshot, fotos: snapshot.fotos.map(publishedPhotoUrl) } : null;
}

export async function getSitemapCars() {
  return rememberData('vehicles', { type: 'sitemap' }, () => repository.getSitemapCars(), { ttlSeconds: process.env.VERCEL === '1' ? 0 : 120 });
}

export async function removeUnusedImages(urls: string[]) {
  const aliases = urls.map(url => [url, getPhotoReferenceAliases(url)] as const);
  const referenced = new Set(await repository.getReferencedPhotos([...new Set(aliases.flatMap(([, candidates]) => candidates))]));
  const { deleteImagesFromR2 } = await import('./storageService.ts');
  await deleteImagesFromR2(aliases.filter(([, candidates]) => !candidates.some(candidate => referenced.has(candidate))).map(([url]) => url));
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function removeOrQueueUnusedImages(urls: string[]) {
  try {
    await removeUnusedImages(urls);
  } catch (error) {
    if (error instanceof HttpError && error.status >= 400 && error.status < 500) throw error;
    try {
      const jobId = await cleanupRepository.enqueueMediaCleanup(urls, describeError(error));
      if (jobId == null) throw new Error('No se confirmó el trabajo de limpieza.');
    } catch (queueError) {
      console.error('[media cleanup] No se pudo encolar la compensación:', describeError(queueError));
      throw error;
    }
  }
}

async function processMediaCleanup(job: MediaCleanupJob) {
  try {
    await removeUnusedImages(job.urls);
    return await cleanupRepository.markMediaCleanupComplete(job);
  } catch (error) {
    const message = describeError(error);
    try { await cleanupRepository.markMediaCleanupFailed(job, message); }
    catch (queueError) { console.error('[media cleanup] No se pudo registrar el reintento:', describeError(queueError)); }
    console.error('[media cleanup] Reintento durable pendiente:', { jobId: job.id, message });
    return false;
  }
}

// El cambio de inventario ya se confirmó en SQL y las fotos tienen un trabajo
// durable en outbox. R2 no debe retrasar la respuesta administrativa.
function scheduleMediaCleanup(task: Promise<unknown>) {
  const handled = task.catch((error: unknown) => {
    console.error('[media cleanup] Reintento durable pendiente:', describeError(error));
  });
  try { waitUntil(handled); } catch { /* El servidor local deja completar la promesa. */ }
}

export async function retryPendingMediaCleanup(limit = 25) {
  const jobs = await cleanupRepository.claimMediaCleanupJobs(limit);
  let completed = 0;
  for (const job of jobs) {
    if (await processMediaCleanup(job)) completed += 1;
  }
  return { processed: jobs.length, completed, pending: jobs.length - completed };
}

const runWithoutTiming: MeasureStage = (_name, run) => run();

async function readCommittedCatalogVersion(measure: MeasureStage = runWithoutTiming) {
  invalidateData('config');
  try {
    return await measure('catalog-revision', getCatalogRevision);
  } catch (error) {
    // La escritura y su incremento ya se confirmaron juntos. Un fallo de esta
    // lectura auxiliar no debe convertir un alta exitosa en un reintento doble.
    console.error('[catalog] Mutación confirmada; no se pudo leer su revisión:', describeError(error));
    return null;
  }
}

function dispatchBackgroundFlyerScan(autoId: string, fotos: string[]) {
  if (!autoId || !Array.isArray(fotos) || fotos.length === 0) return;
  const task = scanCarForFinancing(autoId, fotos).catch(err => {
    console.error('[Flyer Scan Background Error]:', err?.message);
  });
  try {
    waitUntil(task);
  } catch { /* El servidor local deja completar la promesa. */ }
}

export async function createAuto(
  data: CreateVehicle, requestId?: string, measure: MeasureStage = runWithoutTiming, operation?: AdminOperation,
): Promise<VehicleSaveReceipt> {
  const id = await measure('vehicle-write', () => requestId ? (operation ? repository.createAutoOnce(data, requestId, operation) : repository.createAutoOnce(data, requestId)) : repository.createAuto(data));
  invalidateData('vehicles');
  if (operation?.version) invalidateData('config');
  const version = operation?.version ?? await readCommittedCatalogVersion(measure);
  if (id === null) return { ok: true, id: requestId, version };
  if (!operation?.replayed) dispatchBackgroundFlyerScan(id, data.fotos);
  return { ok: true, id, version };
}
export async function updateAuto(
  id: string, data: UpdateVehicle, expectedRevision?: string, measure: MeasureStage = runWithoutTiming,
  operation?: AdminOperation,
): Promise<VehicleSaveReceipt> {
  const updated = await measure('vehicle-write', () => operation ? repository.updateAuto(id, data, expectedRevision, operation)
    : expectedRevision ? repository.updateAuto(id, data, expectedRevision) : repository.updateAuto(id, data));
  if (!updated) {
    if (expectedRevision && await repository.getAutoById(id, true)) {
      throw new HttpError(409, 'El vehículo cambió mientras lo editabas. Revisá la ficha actual antes de volver a guardar.');
    }
    throw new HttpError(404, 'Vehículo no encontrado');
  }
  invalidateData('vehicles');
  if (operation?.version) invalidateData('config');
  const version = operation?.version ?? await readCommittedCatalogVersion(measure);
  const photosChanged = updated.needs_flyer_scan ?? (updated.photos_changed ||
    (Array.isArray(updated.added_urls) && updated.added_urls.length > 0) ||
    (Array.isArray(updated.cleanup_urls) && updated.cleanup_urls.length > 0));
  if (photosChanged) {
    if (!operation?.replayed) dispatchBackgroundFlyerScan(id, data.fotos);
  }
  const entry = updated.catalog_entry;
  return { ok: true, cleanupPending: false, version, ...(updated.edit_revision ? { editRevision: updated.edit_revision } : {}),
    ...(entry ? { catalogEntry: { ...entry, fotos: entry.fotos?.map(publishedPhotoUrl) ?? null } } : {}) };
}
export async function deleteAuto(id: string, operation?: AdminOperation): Promise<VehicleDeleteReceipt> {
  const deleted = await (operation ? repository.deleteAuto(id, operation) : repository.deleteAuto(id));
  if (!deleted) throw new HttpError(404, 'Vehículo no encontrado');
  invalidateData('vehicles');
  if (operation?.version) invalidateData('config');
  const version = operation?.version ?? await readCommittedCatalogVersion();
  return { ok: true, cleanupPending: false, version, ...(deleted.soft_deleted ? { softDeleted: true } : {}), ...(deleted.deleted_at ? { deletedAt: deleted.deleted_at } : {}) };
}

export async function restoreAuto(id: string, operation?: AdminOperation) {
  const restored = await (operation ? repository.restoreAuto(id, operation) : repository.restoreAuto(id));
  if (!restored) throw new HttpError(404, 'Vehículo no encontrado en la papelera');
  invalidateData('vehicles');
  if (operation?.version) invalidateData('config');
  const version = operation?.version ?? await readCommittedCatalogVersion();
  return { ok: true, id: restored.id, sold_at: restored.sold_at || null, estado: restored.estado, version };
}

async function finishArchivedMutation<Result extends { id: string }>(
  id: string, result: Result | null, missingRepublishCondition = false, operation?: AdminOperation,
): Promise<MutationReceipt & Result> {
  if (!result) {
    const existing = await repository.getAutoById(id, true);
    if (!existing) throw new HttpError(404, 'Vehículo no encontrado');
    if (missingRepublishCondition && !existing.deleted_at && requiresRepublishCondition(existing)) {
      throw new HttpError(409, 'Elegí la condición del vehículo antes de volver a publicarlo.');
    }
    throw new HttpError(409, 'El vehículo cambió de sección. Actualizá el listado y reintentá.');
  }
  invalidateData('vehicles');
  if (operation?.version) invalidateData('config');
  const version = operation?.version ?? await readCommittedCatalogVersion();
  return { ok: true, ...result, version };
}

export async function markAutoSold(id: string, operation?: AdminOperation) {
  return finishArchivedMutation(id, await (operation ? repository.markAutoSold(id, operation) : repository.markAutoSold(id)), false, operation);
}

export async function unmarkAutoSold(id: string, condition?: CarState, operation?: AdminOperation) {
  return finishArchivedMutation(id, await (operation ? repository.unmarkAutoSold(id, condition, operation) : repository.unmarkAutoSold(id, condition)), condition === undefined, operation);
}

export async function permanentlyDeleteAuto(id: string, operation?: AdminOperation): Promise<PermanentDeleteReceipt> {
  const result = await finishArchivedMutation(id, await (operation ? repository.permanentlyDeleteAuto(id, operation) : repository.permanentlyDeleteAuto(id)), false, operation);
  scheduleMediaCleanup(retryPendingMediaCleanup());
  return { ...result, cleanupPending: false };
}

export async function emptyTrash(targets?: readonly TrashTarget[], operation?: AdminOperation): Promise<EmptyTrashReceipt> {
  const result = await (targets || operation ? repository.emptyTrash(targets, operation) : repository.emptyTrash());
  invalidateData('vehicles');
  if (operation?.version) invalidateData('config');
  const version = operation?.version ?? await readCommittedCatalogVersion();
  scheduleMediaCleanup(retryPendingMediaCleanup());
  return { ok: true, count: result.count, version };
}

export async function purgeExpiredTrash(retentionDays = 30) {
  const count = await repository.purgeExpiredTrash(retentionDays);
  if (count > 0) {
    invalidateData('vehicles');
    invalidateData('config');
  }
  // También reintenta trabajos anteriores cuando hoy no venció ningún auto.
  // Los triggers de DELETE ya encolaron las fotos en la misma transacción SQL.
  scheduleMediaCleanup(retryPendingMediaCleanup());
  return { ok: true, purged: count };
}
