export type PhotoNavigationMethod = 'arrow' | 'swipe' | 'keyboard' | 'thumbnail';

/**
 * Envía evento de navegación de fotos a Google Tag Manager / GA4
 *
 * @param {Object} params
 * @param {string|number} params.carId - ID del vehículo
 * @param {string} [params.carTitle] - Marca y modelo del vehículo
 * @param {number} [params.photoIndex] - Índice de la foto actual (1-based)
 * @param {number} [params.totalPhotos] - Cantidad total de fotos
 * @param {'arrow'|'swipe'|'keyboard'|'thumbnail'} [params.method='arrow'] - Método de navegación
 */
export function trackCarPhotoNavigation({
  carId,
  carTitle = '',
  photoIndex = 1,
  totalPhotos = 1,
  method = 'arrow',
}: {
  carId?: string | number | null;
  carTitle?: string;
  photoIndex?: number;
  totalPhotos?: number;
  method?: PhotoNavigationMethod;
}) {
  if (typeof window === 'undefined' || !carId) return;

  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: 'car_photo_navigation',
      car_identifier: `nav-auto-${carId}`,
      car_id: String(carId),
      car_title: carTitle,
      photo_index: photoIndex,
      total_photos: totalPhotos,
      navigation_method: method,
    });
  } catch (err) {
    console.error('Error enviando evento a dataLayer:', err);
  }
}
