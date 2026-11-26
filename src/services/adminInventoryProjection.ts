import { existingPhotoDraftId } from '../types/vehiclePhotos.js';
import { isCarOwner } from '../../shared/carOwners.js';
import type { AdminVehicleRow, CatalogPage } from '../types/catalog.js';
import type { AdminWorkEntry } from './adminCommands.js';
import { compareCatalogVersions } from '../lib/catalogRevision.js';
import { normalizeCarPhotos } from '../lib/carNormalizer.js';
import { projectAdminPhotoChange } from './adminPhotoProjection.js';

export function projectAdminInventory(base: CatalogPage<AdminVehicleRow>, work: readonly AdminWorkEntry[],
  previews: ReadonlyMap<File, string> = new Map()): CatalogPage<AdminVehicleRow> {
  const rows = new Map(base.data.map(row => [String(row.id), row]));
  let changed = false;
  let exchangeRate = base.exchangeRate;
  for (const entry of work) {
    const { command, receipt, status } = entry;
    if (status === 'failed') continue;
    if (status === 'confirmed' && receipt?.version && base.version != null &&
        compareCatalogVersions(base.version, receipt.version) >= 0) continue;
    const date = new Date(entry.createdAt).toISOString();
    switch (command.kind) {
      case 'rate':
        exchangeRate = receipt?.value ?? command.value;
        changed = true;
        break;
      case 'save': {
        const { draft, vehicleId } = command;
        const previous = rows.get(vehicleId);
        const current = previous ?? command.base;
        const earlierCrops = new Map((command.crops ?? []).map(({ index }) => {
          const baseUrl = command.base?.fotos[index] ?? '';
          return [existingPhotoDraftId(baseUrl, index), normalizeCarPhotos(current?.fotos)[index]] as const;
        }));
        const fotos = receipt?.fotos ?? [
          ...draft.existingPhotos.map(photo => photo.pendingFile
            ? previews.get(photo.pendingFile) ?? photo.url
            : earlierCrops.get(photo.id) ?? photo.url),
          ...draft.newFiles.map(({ file }) => previews.get(file)),
        ].filter((url): url is string => Boolean(url));
        rows.set(vehicleId, { ...current, ...draft.values, id: vehicleId, fotos, fotos_total: fotos.length,
          propietario: isCarOwner(draft.values.propietario) ? draft.values.propietario : null, fecha_agregacion: previous?.fecha_agregacion || date, updated_at: date });
        changed = true;
        break;
      }
      case 'crop':
      case 'restore-photo': {
        const key = String(command.photo.id);
        const current = rows.get(key);
        if (!current) continue;
        const fotos = [...normalizeCarPhotos(current.fotos)];
        const currentUrl = fotos[command.photo.index];
        if (!currentUrl) continue;
        const change = projectAdminPhotoChange(command, receipt, currentUrl, current.fotos_historial ?? {}, date, previews);
        if (!change) continue;
        fotos[command.photo.index] = change.url;
        const history = { ...current.fotos_historial };
        if (!fotos.includes(currentUrl)) delete history[currentUrl];
        if (change.revisions.length) history[change.url] = change.revisions;
        rows.set(key, { ...current, fotos, fotos_historial: history, updated_at: date });
        changed = true;
        break;
      }
      case 'move': {
        const key = String(command.auto.id);
        const current = rows.get(key) ?? command.auto;
        switch (command.action) {
          case 'trash':
            rows.set(key, { ...current, deleted_at: receipt?.deletedAt ?? date, updated_at: date });
            break;
          case 'restore':
            rows.set(key, { ...current, deleted_at: null, updated_at: date });
            break;
          case 'sell':
            rows.set(key, { ...current, sold_at: receipt?.sold_at || date, updated_at: date });
            break;
          case 'unsell':
            rows.set(key, { ...current, sold_at: null, estado: command.condition ?? current.estado, updated_at: date });
            break;
          case 'permanent-delete':
            rows.delete(key);
            break;
        }
        changed = true;
        break;
      }
      case 'assign-owner': {
        const key = String(command.id);
        const current = rows.get(key);
        if (!current) continue;
        rows.set(key, { ...current, propietario: command.owner, propietario_entidad: command.entity || null, updated_at: date });
        changed = true;
        break;
      }
      case 'empty-trash':
        for (const target of command.targets) {
          if (rows.get(target.id)?.deleted_at === target.deleted_at || target.source) rows.delete(target.id);
        }
        changed = true;
        break;
    }
  }
  return changed ? { ...base, exchangeRate, data: [...rows.values()], total: rows.size } : base;
}
