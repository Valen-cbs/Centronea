import { api } from '../lib/apiClient.js';
import type { z } from 'zod';
import type { parsedCarSchema, parseRequestSchema } from '../../api/_schemas/carParsingSchemas.ts';

type DraftRequest = z.input<typeof parseRequestSchema>;
type DraftResult = z.output<typeof parsedCarSchema>;

/** Solicita una propuesta parcial; la vista decide cuándo incorporarla al formulario. */
export async function requestCarDraft({ text, currentState, rate }: DraftRequest, options?: RequestInit) {
  const payload = {
    text: text.trim(),
    currentState,
    ...(rate && Number.isFinite(rate) && rate > 0 ? { rate } : {}),
  };
  const data = options
    ? await api.post<{ result: DraftResult }>('/api/parse-car', payload, options)
    : await api.post<{ result: DraftResult }>('/api/parse-car', payload);
  const { respuestaAsistente, ...changes } = data.result;

  // Resolver duplicación accidental entre USD y ARS si el modelo repite la misma cifra
  if (rate && Number.isFinite(rate) && rate > 0) {
    const { precio, precio_ars } = changes;
    if (precio != null && precio_ars != null && precio > 0 && precio === precio_ars) {
      if (precio >= 100_000) {
        changes.precio = Math.round(precio_ars / rate);
      } else {
        changes.precio_ars = Math.round(precio * rate);
      }
    }
  }

  return {
    assistantMessage: respuestaAsistente,
    changes: Object.fromEntries(
      Object.entries(changes).filter(([field, value]) => value !== null && value !== undefined && value !== ''
        && String(value) !== String(currentState?.[field] ?? '')),
    ),
  };
}
