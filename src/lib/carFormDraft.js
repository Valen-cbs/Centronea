const FORM_DRAFT_PREFIX = 'centronea_car_form_draft_';

export function getFormDraftKey(autoId) {
  return `${FORM_DRAFT_PREFIX}${autoId || 'new'}`;
}

/**
 * Guarda el borrador del formulario en localStorage para proteger
 * los datos del usuario ante recargas involuntarias del navegador móvil.
 */
export function saveCarFormDraft(autoId, values) {
  if (typeof window === 'undefined' || !values || typeof values !== 'object') {
    return;
  }
  try {
    const key = getFormDraftKey(autoId);
    window.localStorage.setItem(key, JSON.stringify(values));
  } catch {
    // Manejo silencioso ante quota excedida o navegación privada estricta
  }
}

/**
 * Carga el borrador del formulario previamente guardado.
 */
export function loadCarFormDraft(autoId) {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const key = getFormDraftKey(autoId);
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Elimina el borrador guardado tras guardar exitosamente o limpiar el formulario.
 */
export function clearCarFormDraft(autoId) {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const key = getFormDraftKey(autoId);
    window.localStorage.removeItem(key);
  } catch {
    // Ignorar errores al remover
  }
}
