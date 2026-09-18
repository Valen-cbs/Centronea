import * as repository from '../_repositories/autosRepository.js';
import { deleteImagesFromR2 } from './storageService.js';
import { getExchangeRate } from './configService.js';
import { HttpError } from '../_lib/httpError.js';

export async function getCatalog(query, isAdmin = false) {
  const needsRate = query.sortBy.startsWith('price_') || query.minPrice !== undefined || query.maxPrice !== undefined;
  const rate = needsRate ? await getExchangeRate() : null;
  return repository.getPaginatedCatalog(query, isAdmin, rate);
}

export async function removeUnusedImages(urls) {
  const referenced = new Set(await repository.getReferencedPhotos(urls));
  await deleteImagesFromR2(urls.filter(url => !referenced.has(url)));
}

async function cleanupPhotos(urls) {
  if (!urls.length) return false;
  try {
    await removeUnusedImages(urls);
    return false;
  } catch (error) {
    // La escritura ya fue confirmada. No devolver un error que induzca a repetirla.
    console.error('[media cleanup] Requiere reintento:', { urls, message: error.message });
    return true;
  }
}

export async function createAuto(data) {
  return { ok: true, id: await repository.createAuto(data) };
}
export async function updateAuto(id, data) {
  const previous = await repository.getAutoById(id);
  if (!previous || !await repository.updateAuto(id, data)) throw new HttpError(404, 'Vehículo no encontrado');
  const removed = (previous.fotos || []).filter(url => !data.fotos.includes(url));
  return { ok: true, cleanupPending: await cleanupPhotos(removed) };
}
export async function deleteAuto(id) {
  const deleted = await repository.deleteAuto(id);
  if (!deleted) throw new HttpError(404, 'Vehículo no encontrado');
  return { ok: true, cleanupPending: await cleanupPhotos(deleted.fotos || []) };
}
