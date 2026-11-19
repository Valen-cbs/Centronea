import type { NumericInput } from '../types/catalog.js';
import { formatKilometers, hasNumericValue } from '../lib/carNormalizer.js';

/**
 * Componente para visualización limpia del kilometraje.
 * Maneja valores nullish distinguiendo 0 km de valores inexistentes/nulos,
 * y resuelve el caso de vehículos con estado 'Nuevo' (0km).
 */
export default function MileageDisplay({ value, estado, emptyLabel = 'Consultar' }: { value?: NumericInput; estado?: string | null; emptyLabel?: string }) {
  if (hasNumericValue(value)) {
    return `${formatKilometers(value)} km`;
  }

  if (estado === 'Nuevo') {
    return '0 km';
  }

  return emptyLabel;
}
