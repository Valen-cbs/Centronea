import { getThumbnailKey } from '../../shared/photoVariants.ts';
import { invalidateData } from '../_lib/dataCache.ts';
import { HttpError } from '../_lib/httpError.ts';
import { resolveR2Photo } from '../_lib/r2PhotoUrls.ts';
import { listLegacyVehiclePhotos, relocateVehiclePhotoReferences } from '../_repositories/photoRelocationRepository.ts';
import type { VehiclePhotoReferences } from '../_repositories/photoRelocationRepository.ts';
import { copyStoredPhotoPair } from './storageService.ts';

const legacyPrefix = 'autos/uploads/';

async function relocateCarPhotos(vehicle: VehiclePhotoReferences, signal: AbortSignal) {
  const history = Object.entries(vehicle.fotos_historial);
  const references = new Set([
    ...(vehicle.fotos ?? []),
    ...history.flatMap(([url, revisions]) => [url, ...revisions.map(revision => revision.url)]),
  ]);
  const replacements = new Map<string, string>();
  const failures = new Set<string>();
  const copied = new Set<string>();

  for (const url of references) {
    signal.throwIfAborted();
    if (!url.includes(`/${legacyPrefix}`)) continue;
    const original = resolveR2Photo(url);
    if (!original?.key.startsWith(legacyPrefix) || !getThumbnailKey(original.key) || failures.has(original.key)) continue;
    const target = `autos/${vehicle.id}/${original.key.slice(legacyPrefix.length)}`;
    if (!copied.has(original.key)) {
      try {
        await copyStoredPhotoPair(original.key, target, AbortSignal.any([signal, AbortSignal.timeout(15_000)]));
        copied.add(original.key);
      } catch (error) {
        failures.add(original.key);
        console.warn('[photo relocation] No se pudo verificar un par:', {
          id: vehicle.id, key: original.key, error: error instanceof Error ? error.name : 'unknown',
        });
        continue;
      }
    }
    replacements.set(url, original.urls[0].slice(0, -original.key.length) + target);
  }

  if (!replacements.size) return { moved: false, failures: failures.size };
  const newUrl = (url: string) => replacements.get(url) ?? url;
  const fotos_historial: VehiclePhotoReferences['fotos_historial'] = {};
  for (const [url, revisions] of history) {
    (fotos_historial[newUrl(url)] ??= []).push(...revisions.map(revision => ({ ...revision, url: newUrl(revision.url) })));
  }
  const moved = await relocateVehiclePhotoReferences(vehicle, {
    fotos: vehicle.fotos?.map(newUrl) ?? null,
    fotos_historial,
    financiacion_foto_url: vehicle.financiacion_foto_url && newUrl(vehicle.financiacion_foto_url),
  }, replacements, signal);
  return { moved, failures: failures.size };
}

/** Reanuda con las referencias que todavía apuntan al prefijo anterior. */
export async function relocateLegacyVehiclePhotos(signal = AbortSignal.timeout(200_000)) {
  const vehicles = await listLegacyVehiclePhotos();
  const movedIds: string[] = [];
  let failures = 0;
  for (let offset = 0; offset < vehicles.length && !signal.aborted; offset += 3) {
    await Promise.all(vehicles.slice(offset, offset + 3).map(async vehicle => {
      try {
        const result = await relocateCarPhotos(vehicle, signal);
        if (result.moved) movedIds.push(vehicle.id);
        failures += result.failures;
      } catch (error) {
        failures++;
        console.warn('[photo relocation] Ficha pendiente:', {
          id: vehicle.id, error: error instanceof HttpError ? error.status : error instanceof Error ? error.name : 'unknown',
        });
      }
    }));
  }
  if (movedIds.length) {
    invalidateData('vehicles');
    invalidateData('config');
  }
  return { movedIds, failures, timedOut: signal.aborted };
}
