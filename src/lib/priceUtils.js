export const USD_TO_ARS_RATE = Number(import.meta.env.VITE_USD_TO_ARS_RATE) || 1450; /**cambiar la cotizacion. */

/**
 * Verifica si un valor puede representarse como número finito.
 * @param {any} value
 * @returns {boolean}
 */
export function hasNumericValue(value) {
  if (value === '' || value === null || value === undefined) return false;
  if (typeof value === 'string' && value.trim() === '') return false;
  return Number.isFinite(Number(value));
}

/**
 * Convierte un precio en USD a ARS
 * @param {number} usd - Precio en USD
 * @returns {number} Precio convertido a ARS
 */
export function convertUSDToARS(usd) {
  if (!Number.isFinite(usd)) {
    return 0;
  }
  return usd * USD_TO_ARS_RATE;
}

/**
 * Obtiene el precio comparable en ARS
 * Si hay precio_ars, lo usa; si no, convierte el precio en USD a ARS
 * @param {number|string} precioUSD - Precio en USD
 * @param {number|string} precioARS - Precio en ARS
 * @returns {number|null} Precio en ARS, o null si no hay precio válido
 */
export function getComparablePrice(precioUSD, precioARS) {
  const precioARSNum = parseOptionalNumber(precioARS);
  if (precioARSNum !== null) {
    return precioARSNum;
  }

  const precioUSDNum = parseOptionalNumber(precioUSD);
  if (precioUSDNum !== null) {
    return convertUSDToARS(precioUSDNum);
  }

  return null;
}

/**
 * Parsea un número opcional, retornando null si no es válido
 * @param {any} value - Valor a parsear
 * @returns {number|null} Número parseado o null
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

  const parsedValue = Number(value);
  return Number.isFinite(parsedValue) ? parsedValue : null;
}
