import { hasNumericValue } from '../lib/priceUtils.js';

function formatPrice(value) {
  return new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 0,
  }).format(Number(value));
}

export default function PriceDisplay({
  precioUSD,
  precioARS,
  className = '',
  primaryClassName = 'text-2xl font-bold text-accent-600 dark:text-accent-400',
  secondaryClassName = 'text-sm font-medium text-slate-500 dark:text-dm-400',
  emptyClassName = 'text-sm font-medium text-slate-500 dark:text-dm-400',
}) {
  const hasUSD = hasNumericValue(precioUSD);
  const hasARS = hasNumericValue(precioARS);

  if (!hasUSD && !hasARS) {
    return <p className={`${emptyClassName} ${className}`.trim()}>Consultar</p>;
  }

  if (hasUSD && hasARS) {
    return (
      <div className={`space-y-1 ${className}`.trim()}>
        <p className={primaryClassName}>$ {formatPrice(precioARS)} ARS</p>
        <p className={secondaryClassName}>US$ {formatPrice(precioUSD)}</p>
      </div>
    );
  }

  if (hasUSD) {
    return <p className={`${primaryClassName} ${className}`.trim()}>US$ {formatPrice(precioUSD)}</p>;
  }

  return <p className={`${primaryClassName} ${className}`.trim()}>$ {formatPrice(precioARS)} ARS</p>;
}
