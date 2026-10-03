import * as repository from '../_repositories/autosRepository.js';
import { getExchangeRate } from './configService.js';
import { updateConfig } from '../_repositories/configRepository.js';
import { HttpError } from '../_lib/httpError.js';
import { invalidateData, rememberData } from '../_lib/dataCache.js';
import * as cleanupRepository from '../_repositories/mediaCleanupRepository.js';
import { waitUntil } from '@vercel/functions';
import { scanCarForFinancing } from './flyerAnalysisService.js';

export async function getCatalog(query, isAdmin = false) {
  const needsRate = query.sortBy.startsWith('price_') || query.minPrice !== undefined || query.maxPrice !== undefined;
  const rate = needsRate ? await getExchangeRate() : null;
  if (isAdmin) return repository.getPaginatedCatalog(query, true, rate);
  return rememberData('vehicles', { type: 'catalog', query, rate },
    () => repository.getPaginatedCatalog(query, false, rate), { ttlSeconds: 90 });
}

export async function getAutoDetail(id, isAdmin = false) {
  if (isAdmin) return repository.getAutoById(id);
  return rememberData('vehicles', { type: 'detail', id }, () => repository.getAutoById(id));
}

export async function getAutoPhotos(id) {
  return rememberData('vehicles', { type: 'photos', id }, () => repository.getFotosByAutoId(id));
}

export async function getSitemapCars() {
  return repository.getSitemapCars();
}

export async function removeUnusedImages(urls) {
  const referenced = new Set(await repository.getReferencedPhotos(urls));
  const { deleteImagesFromR2 } = await import('./storageService.js');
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

export async function retryPendingMediaCleanup(limit = 25) {
  const jobs = await cleanupRepository.getPendingMediaCleanupJobs(limit);
  let completed = 0;
  for (const job of jobs) {
    if (!await cleanupPhotos({ cleanup_job_id: job.id, cleanup_urls: job.urls })) completed += 1;
  }
  return { processed: jobs.length, completed, pending: jobs.length - completed };
}

async function bumpCatalogVersion() {
  const version = Date.now().toString();
  try {
    await updateConfig('catalog_version', version);
    invalidateData('config');
  } catch (error) {
    console.error('[catalog] Error actualizando catalog_version:', error?.message);
  }
  return version;
}

function dispatchBackgroundFlyerScan(autoId, fotos) {
  if (!autoId || !Array.isArray(fotos) || fotos.length === 0) return;
  const task = scanCarForFinancing(autoId, fotos);
  try {
    waitUntil(task);
  } catch {
    task.catch((err) => console.error('[Flyer Scan Background Error]:', err?.message));
  }
}

export async function createAuto(data) {
  const id = await repository.createAuto(data);
  invalidateData('vehicles');
  const version = await bumpCatalogVersion();
  dispatchBackgroundFlyerScan(id, data.fotos);
  return { ok: true, id, version };
}
export async function updateAuto(id, data) {
  const updated = await repository.updateAuto(id, data);
  if (!updated) throw new HttpError(404, 'Vehículo no encontrado');
  invalidateData('vehicles');
  const cleanupPending = await cleanupPhotos(updated);
  const version = await bumpCatalogVersion();
  const photosChanged = (Array.isArray(updated.added_urls) && updated.added_urls.length > 0) ||
                        (Array.isArray(updated.cleanup_urls) && updated.cleanup_urls.length > 0);
  if (photosChanged) {
    dispatchBackgroundFlyerScan(id, data.fotos);
  }
  return { ok: true, cleanupPending, version };
}
export async function deleteAuto(id) {
  const deleted = await repository.deleteAuto(id);
  if (!deleted) throw new HttpError(404, 'Vehículo no encontrado');
  invalidateData('vehicles');
  const version = await bumpCatalogVersion();
  const response = { ok: true, cleanupPending: false, version };
  if (deleted.soft_deleted) response.softDeleted = true;
  return response;
}

export async function restoreAuto(id) {
  const restored = await repository.restoreAuto(id);
  if (!restored) throw new HttpError(404, 'Vehículo no encontrado en la papelera');
  invalidateData('vehicles');
  const version = await bumpCatalogVersion();
  return { ok: true, id: restored.id, version };
}

export async function emptyTrash() {
  const result = await repository.emptyTrash();
  invalidateData('vehicles');
  await retryPendingMediaCleanup();
  const version = await bumpCatalogVersion();
  return { ok: true, count: result.count, version };
}

export async function purgeExpiredTrash(retentionDays = 30) {
  const count = await repository.purgeExpiredTrash(retentionDays);
  if (count > 0) {
    invalidateData('vehicles');
    await retryPendingMediaCleanup();
    await bumpCatalogVersion();
  }
  return { ok: true, purged: count };
}

