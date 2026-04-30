function hasNumericValue(value) {
  if (
    value === '' ||
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return false;
  }

  return Number.isFinite(Number(value));
}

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
