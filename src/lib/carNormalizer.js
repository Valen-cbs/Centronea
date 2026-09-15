export const FALLBACK_PHOTO = '';

/**
 * Normaliza cualquier entrada de foto a una URL string limpia.
 */
function getPhotoUrl(photo) {
  if (!photo) return '';
  if (typeof photo === 'string') return photo.trim();
  if (typeof photo === 'object' && typeof photo.url === 'string') return photo.url.trim();
  return '';
}

/**
 * Normaliza colecciones de fotos (arrays, JSON strings o strings individuales).
 * Garantiza un array de strings con URLs válidas.
 */
export function normalizeCarPhotos(photos) {
  if (!photos) return [];

  if (Array.isArray(photos)) {
    return photos.map(getPhotoUrl).filter(Boolean);
  }

  if (typeof photos === 'string') {
    const trimmed = photos.trim();
    if (!trimmed) return [];

    try {
      const parsed = JSON.parse(trimmed);
      return normalizeCarPhotos(parsed);
    } catch {
      return [trimmed];
    }
  }

  const singleUrl = getPhotoUrl(photos);
  return singleUrl ? [singleUrl] : [];
}

/**
 * Parsea un valor a número finito o null.
 */
export function parseOptionalNumber(value) {
  if (
    value === '' ||
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return null;
  }

  if (typeof value === 'string') {
    const cleaned = value.trim().toLowerCase().replace(/\s*km$/i, '');
    if (cleaned === '' || cleaned === 'null' || cleaned === 'undefined') {
      return null;
    }
    const parsedCleaned = Number(cleaned);
    if (Number.isFinite(parsedCleaned)) {
      return parsedCleaned;
    }
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parsea un entero positivo dentro de un rango máximo.
 * Retorna `fallback` si el valor no es un entero válido >= 1.
 */
export function parsePositiveInteger(value, fallback, max) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.min(parsed, max);
}

/**
 * Verifica si un valor tiene representación numérica finita válida.
 */
export function hasNumericValue(value) {
  return parseOptionalNumber(value) !== null;
}

/**
 * Formatea un número como precio en formato es-AR.
 */
export function formatPrice(value) {
  const num = parseOptionalNumber(value);
  if (num === null) return '';
  return new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 0,
  }).format(num);
}

/**
 * Formatea kilometraje.
 */
export function formatKilometers(value) {
  const num = parseOptionalNumber(value);
  if (num === null) return '';
  return new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 0,
  }).format(num);
}

/**
 * Principio DIP (Inversión de Dependencias):
 * Transforma la respuesta cruda de la base de datos o API en una entidad Car
 * inmutable, predecible y fuertemente tipada para todo el frontend.
 * @param {Object} row - Fila cruda recibida de la API o base de datos.
 * @returns {import('../types/domain.js').AutoCatalogItem|null}
 */
export function normalizeAutoRow(row) {
  if (!row) return null;

  const rawPhotos = normalizeCarPhotos(row.fotos);
  const fotos = rawPhotos;
  const fotosTotal = Math.max(
    parseOptionalNumber(row.fotos_total) ?? fotos.length,
    fotos.length
  );

  const parsedKm = parseOptionalNumber(row.kilometros);
  const estado = (row.estado || 'Usado').trim();
  // Regla de resiliencia y dominio:
  // Si el vehículo está catalogado como "Nuevo" y el kilometraje es null/undefined (por registros históricos
  // o guardados sin alterar la BD), se garantiza que en el modelo de dominio sea 0 km.
  const kilometros = (estado === 'Nuevo' && parsedKm === null) ? 0 : parsedKm;

  return {
    id: row.id,
    marca: (row.marca || '').trim(),
    modelo: (row.modelo || '').trim(),
    anio: parseOptionalNumber(row.anio),
    kilometros,
    precio: parseOptionalNumber(row.precio),
    precio_ars: parseOptionalNumber(row.precio_ars),
    descripcion: (row.descripcion || '').trim(),
    estado,
    fotos,
    fotos_total: fotosTotal,
    hasMultiplePhotos: fotosTotal > 1,
    primaryPhoto: fotos[0],
  };
}

/**
 * Prepara y valida el payload a enviar hacia la API al crear/actualizar un auto.
 */
export function normalizeCarPayload(values, existingPhotos = [], uploadedUrls = []) {
  const precioUSD = parseOptionalNumber(values.precio);
  const precioARS = parseOptionalNumber(values.precio_ars);
  let kilometros = parseOptionalNumber(values.kilometros);
  const anio = parseOptionalNumber(values.anio);
  const estado = (values.estado || 'Usado').trim();

  // Si se publica como Nuevo y no se especificó kilometraje explícito, se establece en 0 km
  if (estado === 'Nuevo' && kilometros === null) {
    kilometros = 0;
  }

  if (!values.marca?.trim()) {
    throw new Error('La marca es obligatoria.');
  }

  if (!values.modelo?.trim()) {
    throw new Error('El modelo es obligatorio.');
  }

  if (anio === null || anio < 1900 || anio > 2099) {
    throw new Error('El año debe ser un número válido entre 1900 y 2099.');
  }

  if (precioUSD === null && precioARS === null) {
    throw new Error('Debes completar al menos un precio en USD o ARS.');
  }

  if (kilometros !== null && kilometros < 0) {
    throw new Error('El kilometraje no puede ser negativo.');
  }

  // Aseguramos que todas las fotos sean strings de URLs limpias
  const cleanExisting = normalizeCarPhotos(existingPhotos);
  const cleanUploaded = normalizeCarPhotos(uploadedUrls);
  const allPhotos = [...cleanExisting, ...cleanUploaded];

  return {
    marca: values.marca.trim(),
    modelo: values.modelo.trim(),
    anio,
    kilometros,
    precio: precioUSD,
    precio_ars: precioARS,
    descripcion: (values.descripcion || '').trim(),
    estado,
    fotos: allPhotos,
  };
}

/**
 * Valida los campos de un vehículo para formularios administrativos.
 * Centraliza las reglas de negocio (SRP & Information Expert).
 * @param {Object} values - Valores de los campos del auto.
 * @param {number} [totalPhotosCount=1] - Cantidad total de fotos disponibles.
 * @returns {{ isValid: boolean, errors: Record<string, string> }}
 */
export function validateCarForm(values, totalPhotosCount = 1) {
  const trimmedMarca = (values.marca || '').trim();
  const trimmedModelo = (values.modelo || '').trim();
  const rawAnio = String(values.anio ?? '').trim();
  const parsedAnio = Number.parseInt(rawAnio, 10);
  const parsedKm = parseOptionalNumber(values.kilometros);
  const finalKm = (values.estado === 'Nuevo' && parsedKm === null) ? 0 : parsedKm;
  const parsedPrecio = parseOptionalNumber(values.precio);
  const parsedPrecioArs = parseOptionalNumber(values.precio_ars);

  const errors = {};

  if (!trimmedMarca) {
    errors.marca = 'Ingresá la marca del vehículo.';
  }

  if (!trimmedModelo) {
    errors.modelo = 'Ingresá el modelo del vehículo.';
  }

  if (!rawAnio) {
    errors.anio = 'El año de fabricación es obligatorio.';
  } else if (Number.isNaN(parsedAnio) || parsedAnio < 1900 || parsedAnio > 2099 || rawAnio.length !== 4) {
    errors.anio = `El año "${rawAnio}" no es válido. Debe tener 4 dígitos entre 1900 y 2099.`;
  }

  if (finalKm !== null && finalKm < 0) {
    errors.kilometros = 'El kilometraje no puede ser un número negativo.';
  }

  if (parsedPrecio === null && parsedPrecioArs === null) {
    errors.precio = 'Debés ingresar al menos un precio de venta: en Dólares (USD) o en Pesos (ARS).';
  }

  if (totalPhotosCount === 0) {
    errors.fotos = 'No se puede publicar un auto sin fotos. Adjuntá al menos una foto real del vehículo.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

