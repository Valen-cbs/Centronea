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
