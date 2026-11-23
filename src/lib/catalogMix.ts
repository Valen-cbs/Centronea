import { DEFAULT_PAGE_SIZE } from '../../shared/constants.js';
import { shuffleWithSeed } from './carouselRotation.js';
import { isEconomyPosition, SAMPLE_MAX_ARS } from '../../shared/catalogMix.js';

// Cada banda recorre una cola circular. Con inventario estable todos sus autos
// llegan al inicio, incluso si el precio más bajo está muy lejos de la mediana.
export function mixCatalog<Row>(rows: Row[], price: (row: Row) => number | null, period: number, economySlots: number) {
  const priced: { row: Row; value: number }[] = [];
  const tail: Row[] = [];
  for (const row of rows) {
    const value = price(row);
    if (value != null && value > SAMPLE_MAX_ARS) priced.push({ row, value });
    else tail.push(row);
  }
  priced.sort((a, b) => b.value - a.value);
  const middle = Math.ceil(priced.length / 2);
  const rotate = (band: typeof priced, stride: number) => {
    const queue = shuffleWithSeed(band, band.length);
    if (!queue.length) return [];
    const step = stride % queue.length || 1;
    const offset = period * step % queue.length;
    return [...queue.slice(offset), ...queue.slice(0, offset)].map(item => item.row);
  };
  const higher = rotate(priced.slice(0, middle), DEFAULT_PAGE_SIZE - economySlots);
  const lower = rotate(priced.slice(middle), economySlots);
  const mixed: Row[] = [];
  let high = 0, low = 0;
  for (let i = 1; i <= priced.length; i++) {
    const economical = isEconomyPosition(i, economySlots);
    if (low < lower.length && (economical || high === higher.length)) mixed.push(lower[low++]);
    else mixed.push(higher[high++]);
  }
  return mixed.concat(tail);
}
