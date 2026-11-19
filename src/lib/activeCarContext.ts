/**
 * Registro y resolución de contexto del auto activo en pantalla para CentroAI.
 * Principio SRP / Information Expert: Determina qué vehículo está visualizando el usuario (0ms en memoria)
 * y genera saludos y sugerencias contextuales para el asesor virtual.
 */

import { readCatalogSnapshot, getCachedDetail } from './catalogCache.js';
import { normalizeAutoRow } from './carNormalizer.js';
import type { PublicVehicleRow, VehicleId } from '../types/catalog.js';
import type { AutoCatalogItem } from '../types/domain.js';

export type ActiveCar = { id: VehicleId; marca?: string; modelo?: string; anio?: number | null };

export const DEFAULT_GREETING =
  '¡Hola! Soy **CentroAI** ¿En qué vehículo o consulta te puedo orientar hoy?';

/**
 * Extrae el identificador del auto a partir de la ruta del navegador.
 *
 * @param {string} pathname - Ej: "/auto/00000000-0000-4000-8000-000000000001"
 * @returns {string|null} ID del vehículo o null si no se encuentra en una ficha.
 */
export function extractCarIdFromPath(pathname: unknown): string | null {
  if (!pathname || typeof pathname !== 'string') return null;
  const match = pathname.match(/^\/auto\/([^/?#]+)/i);
  try {
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

/**
 * Resuelve la entidad del auto activo en memoria (0ms, sin llamadas HTTP).
 *
 * @param {string} pathname
 * @param {Object} [locationState] - Estado opcional de React Router (location.state)
 * @returns {Object|null} Auto normalizado o null si no está en una ficha.
 */
export function resolveActiveCar(
  pathname: string,
  locationState: { auto?: PublicVehicleRow } | null = null,
): AutoCatalogItem | { id: string } | null {
  const carId = extractCarIdFromPath(pathname);
  if (!carId) return null;

  // 1. Si vino por navegación interna con el objeto completo en location.state
  const stateAuto = locationState?.auto;
  if (stateAuto && String(stateAuto.id) === String(carId)) {
    return normalizeAutoRow(stateAuto);
  }

  // 2. Si está en el snapshot del catálogo en memoria (20-50 autos)
  try {
    const snapshot = readCatalogSnapshot();
    const foundInSnapshot = snapshot?.data?.find((c) => String(c.id) === String(carId));
    if (foundInSnapshot) {
      return normalizeAutoRow(foundInSnapshot);
    }
  } catch {}

  // 3. Si está en el caché de detalle individual
  try {
    const cachedDetail = getCachedDetail(carId);
    if (cachedDetail) {
      return normalizeAutoRow(cachedDetail);
    }
  } catch {}

  // 4. Si solo tenemos el ID
  return { id: carId };
}

/**
 * Genera el saludo de apertura de CentroAI personalizado según el auto en pantalla.
 *
 * @param {Object|null} car - Auto activo resuelto
 * @returns {string} Mensaje de saludo en Markdown
 */
export function generateContextualGreeting(car: ActiveCar | null) {
  if (car && car.marca && car.modelo) {
    const anioStr = car.anio ? ` ${car.anio}` : '';
    return `¡Hola! Soy **CentroAI** ¿En qué te puedo orientar sobre este **${car.marca} ${car.modelo}${anioStr}**?`;
  }
  return DEFAULT_GREETING;
}

/**
 * Retorna sugerencias rápidas adaptadas al auto que el usuario está viendo.
 *
 * @param {Object|null} car
 * @returns {string[]} Lista de 3 sugerencias para los botones de acceso rápido.
 */
export function getContextualSuggestions(car: ActiveCar | null) {
  if (car && car.marca && car.modelo) {
    return [
      `¿Cuánto vale y qué financiación tiene este ${car.modelo}?`,
      '¿Aceptan mi auto usado en permuta?',
      '¿Puedo coordinar una visita para ir a verlo?',
    ];
  }

  return [
    '¿Qué autos tienen disponibles?',
    '¿Cómo funciona la financiación?',
    '¿Toman usados en permuta?',
  ];
}
