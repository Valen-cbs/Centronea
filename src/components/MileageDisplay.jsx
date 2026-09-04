import { hasNumericValue } from '../lib/priceUtils.js';

function formatKilometers(value) {
  return new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 0,
  }).format(Number(value));
}

export default function MileageDisplay({ value, emptyLabel = 'NULL' }) {
  if (!hasNumericValue(value)) {
    return emptyLabel;
  }

  return `${formatKilometers(value)} km`;
}
