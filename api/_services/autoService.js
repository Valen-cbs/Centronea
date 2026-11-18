import * as repository from '../_repositories/autosRepository.js';
import { getCatalogRevision } from '../_repositories/configRepository.ts';
import { HttpError } from '../_lib/httpError.ts';
import { invalidateData, rememberData } from '../_lib/dataCache.ts';
import * as cleanupRepository from '../_repositories/mediaCleanupRepository.ts';
import { waitUntil } from '@vercel/functions';
import { scanCarForFinancing } from './flyerAnalysisService.js';
import { toPublicAuto } from '../../shared/publicAuto.js';
export { toPublicAuto } from '../../shared/publicAuto.js';

/** @param {Partial<import('../_schemas/autoSchemas.ts').AutoQuery> & {sortBy: string}} query */
export async function getCatalog(query, isAdmin = false) {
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
    : await rememberData('vehicles', { type: 'catalog', query }, load, { ttlSeconds: 90 });
  return isAdmin ? catalog : { ...catalog, data: catalog.data.map(toPublicAuto) };
}

export async function getAutoDetail(id, isAdmin = false) {
  if (isAdmin) return repository.getAutoById(id, true);
  return rememberData('vehicles', { type: 'detail', id }, () => repository.getAutoById(id));
}

export const getUnassignedAutos = () => repository.getUnassignedAutos();

/**
 * @param {string} id
 * @param {import('../../shared/vehicleCommands.js').ReplacePhotoCommand} data
 * @returns {Promise<import('../../shared/vehicleCommands.js').ReplacePhotoReceipt>}
 */
export async function updateAutoPhoto(id, data) {
  const updated = await repository.updateAutoPhoto(id, data);
  if (!updated) {
    if (!await repository.getAutoById(id, true)) throw new HttpError(404, 'Vehículo no encontrado');
    throw new HttpError(409, 'La foto cambió. Cerrá la galería y volvé a intentarlo.');
  }
  invalidateData('vehicles');
  const version = await readCommittedCatalogVersion();
  dispatchBackgroundFlyerScan(id, updated.fotos);
  return { ok: true, fotos: updated.fotos, version };
}

/**
 * @param {string} id
 * @param {import('../../shared/vehicleCommands.js').AssignOwnerCommand} data
 * @returns {Promise<import('../../shared/vehicleCommands.js').AssignOwnerReceipt>}
 */
export async function assignAutoOwner(id, data) {
  const updated = await repository.assignAutoOwner(id, data);
  if (!updated) {
    if (!await repository.getAutoById(id, true)) throw new HttpError(404, 'Vehículo no encontrado');
    throw new HttpError(409, 'Este vehículo ya tiene propietario. Actualizá los pendientes para continuar.');
  }
  invalidateData('vehicles');
  const version = await readCommittedCatalogVersion();
  return { ok: true, ...updated, version };
}

export async function getAutoPhotos(id, isAdmin = false) {
  const snapshot = await getAutoPhotoSnapshot(id, isAdmin);
  return snapshot?.fotos ?? null;
}

export async function getAutoPhotoSnapshot(id, isAdmin = false) {
  if (isAdmin) return repository.getAutoPhotoSnapshot(id, true);
  return rememberData('vehicles', { type: 'photos', id }, () => repository.getAutoPhotoSnapshot(id));
}

export async function getSitemapCars() {
  return rememberData('vehicles', { type: 'sitemap' }, () => repository.getSitemapCars(), { ttlSeconds: 120 });
}

export async function removeUnusedImages(urls) {
  const referenced = new Set(await repository.getReferencedPhotos(urls));
  const { deleteImagesFromR2 } = await import('./storageService.ts');
  await deleteImagesFromR2(urls.filter(url => !referenced.has(url)));
}

async function cleanupPhotos({ cleanup_job_id: jobId, cleanup_urls: urls = [] }) {
  if (!jobId || !urls.length) return false;
  try {
    await removeUnusedImages(urls);
    await cleanupRepository.markMediaCleanupComplete(jobId);
    return false;
  } catch (error) {
    try { await cleanupRepository.markMediaCleanupFailed(jobId, error.message); }
    catch (queueError) { console.error('[media cleanup] No se pudo registrar el reintento:', queueError.message); }
    console.error('[media cleanup] Reintento durable pendiente:', { jobId, message: error.message });
    return true;
  }
}

// El cambio de inventario ya se confirmó en SQL y las fotos tienen un trabajo
// durable en outbox. R2 no debe retrasar la respuesta administrativa.
function scheduleMediaCleanup(task) {
  const handled = task.catch(error => {
    console.error('[media cleanup] Reintento durable pendiente:', error.message);
  });
  try { waitUntil(handled); } catch { /* El servidor local deja completar la promesa. */ }
}

export async function retryPendingMediaCleanup(limit = 25) {
  const jobs = await cleanupRepository.getPendingMediaCleanupJobs(limit);
  let completed = 0;
  for (const job of jobs) {
    if (!await cleanupPhotos({ cleanup_job_id: job.id, cleanup_urls: job.urls })) completed += 1;
  }
  return { processed: jobs.length, completed, pending: jobs.length - completed };
}

async function readCommittedCatalogVersion() {
  invalidateData('config');
  try {
    return await getCatalogRevision();
  } catch (error) {
    // La escritura y su incremento ya se confirmaron juntos. Un fallo de esta
    // lectura auxiliar no debe convertir un alta exitosa en un reintento doble.
    console.error('[catalog] Mutación confirmada; no se pudo leer su revisión:', error?.message);
    return null;
  }
}

function dispatchBackgroundFlyerScan(autoId, fotos) {
  if (!autoId || !Array.isArray(fotos) || fotos.length === 0) return;
  const task = scanCarForFinancing(autoId, fotos).catch(err => {
    console.error('[Flyer Scan Background Error]:', err?.message);
  });
  try {
    waitUntil(task);
  } catch { /* El servidor local deja completar la promesa. */ }
}

export async function createAuto(data) {
  const id = await repository.createAuto(data);
  invalidateData('vehicles');
  const version = await readCommittedCatalogVersion();
  dispatchBackgroundFlyerScan(id, data.fotos);
  return { ok: true, id, version };
}
export async function updateAuto(id, data) {
  const updated = await repository.updateAuto(id, data);
  if (!updated) throw new HttpError(404, 'Vehículo no encontrado');
  invalidateData('vehicles');
  scheduleMediaCleanup(cleanupPhotos(updated));
  const version = await readCommittedCatalogVersion();
  const photosChanged = updated.needs_flyer_scan ?? (updated.photos_changed ||
    (Array.isArray(updated.added_urls) && updated.added_urls.length > 0) ||
    (Array.isArray(updated.cleanup_urls) && updated.cleanup_urls.length > 0));
  if (photosChanged) {
    dispatchBackgroundFlyerScan(id, data.fotos);
  }
  return { ok: true, cleanupPending: false, version };
}
export async function deleteAuto(id) {
  const deleted = await repository.deleteAuto(id);
  if (!deleted) throw new HttpError(404, 'Vehículo no encontrado');
  invalidateData('vehicles');
  const version = await readCommittedCatalogVersion();
  const response = { ok: true, cleanupPending: false, version };
  if (deleted.soft_deleted) response.softDeleted = true;
  return response;
}

export async function restoreAuto(id) {
  const restored = await repository.restoreAuto(id);
  if (!restored) throw new HttpError(404, 'Vehículo no encontrado en la papelera');
  invalidateData('vehicles');
  const version = await readCommittedCatalogVersion();
  return { ok: true, id: restored.id, sold_at: restored.sold_at || null, version };
}

async function finishArchivedMutation(id, result) {
  if (!result) {
    const existing = await repository.getAutoById(id, true);
    if (!existing) throw new HttpError(404, 'Vehículo no encontrado');
    throw new HttpError(409, 'El vehículo cambió de sección. Actualizá el listado y reintentá.');
  }
  invalidateData('vehicles');
  const version = await readCommittedCatalogVersion();
  return { ok: true, ...result, version };
}

export async function markAutoSold(id) {
  return finishArchivedMutation(id, await repository.markAutoSold(id));
}

export async function unmarkAutoSold(id) {
  return finishArchivedMutation(id, await repository.unmarkAutoSold(id));
}

export async function permanentlyDeleteAuto(id) {
  const result = await finishArchivedMutation(id, await repository.permanentlyDeleteAuto(id));
  scheduleMediaCleanup(retryPendingMediaCleanup());
  return { ...result, cleanupPending: false };
}

export async function emptyTrash() {
  const result = await repository.emptyTrash();
  invalidateData('vehicles');
  const version = await readCommittedCatalogVersion();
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
