import { SAMPLE_MAX_ARS } from '../../shared/catalogMix.ts';
import type { AgentPromptVehicle } from './agentPrompt.ts';

const number = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

export function buildStockReply(inventory: AgentPromptVehicle[]) {
  if (inventory.length === 0) return 'En este momento no hay vehículos publicados en el catálogo.';

  const stock = inventory.flatMap(car => {
    const title = [car.marca, car.modelo, car.anio].filter(Boolean).join(' ')
      .replaceAll('[', '(').replaceAll(']', ')').replace(/\s+/g, ' ').trim();
    const price = Number(car.precio_ars);
    return title && car.marca?.trim() && car.modelo?.trim() && Number.isFinite(price) && price > SAMPLE_MAX_ARS
      ? [{ car, title, price }] : [];
  }).sort((left, right) => right.price - left.price);
  if (!stock.length) return null;

  // Un vehículo de cada tramo de precio. Al pedir otra respuesta cambia la selección dentro de los tramos.
  const count = Math.min(4, stock.length);
  const lines = Array.from({ length: count }, (_, index) => {
    const from = Math.floor(index * stock.length / count);
    const to = Math.floor((index + 1) * stock.length / count);
    const { car, title, price } = stock[from + Math.floor(Math.random() * (to - from))];
    const usd = Number(car.precio_usd);
    const prices = Number.isFinite(usd) && usd > 0
      ? `USD ${number.format(usd)} / ARS $${number.format(price)}` : `ARS $${number.format(price)}`;
    const km = car.kilometros ?? (car.estado === 'Nuevo' ? 0 : null);
    return `- [${title}](/auto/${encodeURIComponent(car.id)}) - ${prices}${km == null ? '' : ` (${number.format(Number(km))} km)`}`;
  });

  return `Te muestro algunas opciones disponibles en Centronea.\n\n${lines.join('\n')}\n\n¿Qué tipo de vehículo buscás o qué presupuesto tenés en mente?`;
}
