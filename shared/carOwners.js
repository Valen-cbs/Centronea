export const CAR_OWNERS = /** @type {const} */ (['Miguel', 'Caruso', 'Ambos', 'Otra entidad']);

/** @param {unknown} value @returns {value is (typeof CAR_OWNERS)[number]} */
export function isCarOwner(value) {
  return CAR_OWNERS.some(owner => owner === value);
}
