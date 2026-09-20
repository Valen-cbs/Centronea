/**
 * Constantes compartidas del dominio Centronea.
 */
export const MIGUEL_WHATSAPP_PHONE = '5493624966677';
export const DEFAULT_PAGE_SIZE = 12;
export const MAX_CAR_PHOTOS = 50;

/**
 * Genera un enlace oficial de WhatsApp https://wa.me/
 * @param {{ phone?: string, text?: string }} options
 * @returns {string}
 */
export function buildWhatsAppUrl({ phone = MIGUEL_WHATSAPP_PHONE, text = '' } = {}) {
  const cleanPhone = (phone || MIGUEL_WHATSAPP_PHONE).replace(/\D/g, '');
  if (!text) {
    return `https://wa.me/${cleanPhone}`;
  }
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}
