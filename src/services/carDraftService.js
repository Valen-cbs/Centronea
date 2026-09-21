import { api } from '../lib/apiClient.js';

/** Solicita una propuesta parcial; la vista decide cuándo incorporarla al formulario. */
export async function requestCarDraft({ text, currentState, rate }, options) {
  const payload = {
    text: text.trim(),
    currentState,
    ...(rate && Number.isFinite(rate) && rate > 0 ? { rate } : {}),
  };
  const data = options
    ? await api.post('/api/parse-car', payload, options)
    : await api.post('/api/parse-car', payload);
  const { respuestaAsistente, ...changes } = data.result;

  // Conservar el redondeo y la precedencia de la ficha asistida existente.
  if (rate && Number.isFinite(rate) && rate > 0) {
    const hasUSD = changes.precio != null && changes.precio > 0;
    const hasARS = changes.precio_ars != null && changes.precio_ars > 0;
    if (hasUSD && hasARS && changes.precio === changes.precio_ars) {
      if (changes.precio >= 100_000) {
        changes.precio = Math.round(changes.precio_ars / rate);
      } else {
        changes.precio_ars = Math.round(changes.precio * rate);
      }
    } else if (hasARS && !hasUSD) {
      changes.precio = Math.round(changes.precio_ars / rate);
    } else if (hasUSD && !hasARS) {
      changes.precio_ars = Math.round(changes.precio * rate);
    }
  }

  return {
    assistantMessage: respuestaAsistente,
    changes: Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== null && value !== undefined && value !== ''),
    ),
  };
}
