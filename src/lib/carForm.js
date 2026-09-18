import { carFieldsSchema, carWriteSchema } from '../../shared/carSchemas.js';
import { normalizeCarPhotos } from './carNormalizer.js';

/**
 * Prepara y valida el payload a enviar hacia la API al crear/actualizar un auto.
 */
export function normalizeCarPayload(values, existingPhotos = [], uploadedUrls = []) {
  return carWriteSchema.parse({
    ...values,
    fotos: [...normalizeCarPhotos(existingPhotos), ...normalizeCarPhotos(uploadedUrls)],
  });
}

/**
 * Valida los campos de un vehículo para formularios administrativos.
 * Centraliza las reglas de negocio (SRP & Information Expert).
 * @param {Object} values - Valores de los campos del auto.
 * @param {number} [totalPhotosCount=1] - Cantidad total de fotos disponibles.
 * @returns {{ isValid: boolean, errors: Record<string, string> }}
 */
export function validateCarForm(values, totalPhotosCount = 1) {
  const result = carFieldsSchema.safeParse(values);
  const errors = {};
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0];
      if (!errors[field]) errors[field] = issue.message;
    }
  }
  if (totalPhotosCount < 1) errors.fotos = 'El vehículo debe tener al menos una foto.';
  if (totalPhotosCount > 50) errors.fotos = 'El vehículo admite hasta 50 fotos.';
  return { isValid: Object.keys(errors).length === 0, errors };
}
