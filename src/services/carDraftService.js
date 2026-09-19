import { api } from '../lib/apiClient.js';

/** Solicita una propuesta parcial; la vista decide cuándo incorporarla al formulario. */
export async function requestCarDraft({ text, currentState, rate }) {
  const data = await api.post('/api/parse-car', { text: text.trim(), currentState });
  const { respuestaAsistente, ...changes } = data.result;

  // Conservar el redondeo y la precedencia de la ficha asistida existente.
  if (rate && Number.isFinite(rate) && rate > 0) {
    const hasUSD = changes.precio != null && changes.precio > 0;
    const hasARS = changes.precio_ars != null && changes.precio_ars > 0;
    if (hasARS && !hasUSD) changes.precio = Math.round(changes.precio_ars / rate);
    else if (hasUSD && !hasARS) changes.precio_ars = Math.round(changes.precio * rate);
  }

  return {
    assistantMessage: respuestaAsistente,
    changes: Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== null && value !== undefined && value !== ''),
    ),
  };
}
