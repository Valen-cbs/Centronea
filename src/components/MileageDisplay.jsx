import { formatKilometers, hasNumericValue } from '../lib/priceUtils.js';

export default function MileageDisplay({ value, emptyLabel = 'NULL' }) {
  if (!hasNumericValue(value)) {
    return emptyLabel;
  }

  return `${formatKilometers(value)} km`;
}
