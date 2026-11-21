import { api } from '../lib/apiClient.js';
import type { z } from 'zod';
import type { parseRequestSchema } from '../../api/_schemas/carParsingSchemas.ts';
import type { SanitizedDraft } from '../../api/_services/carParsingService.ts';

type DraftRequest = Omit<z.input<typeof parseRequestSchema>, 'rate'> & { rate?: number | null };

/** Solicita una propuesta parcial; la vista decide cuándo incorporarla al formulario. */
export async function requestCarDraft({ text, currentState, rate, inputMode, alternateText }: DraftRequest, options?: RequestInit) {
  const payload = {
    text: text.trim(),
    currentState,
    ...(rate && Number.isFinite(rate) && rate > 0 ? { rate } : {}),
    ...(inputMode && { inputMode }),
    ...(inputMode === 'voice' && alternateText && { alternateText }),
  };
  const data = options
    ? await api.post<{ result: SanitizedDraft }>('/api/parse-car', payload, options)
    : await api.post<{ result: SanitizedDraft }>('/api/parse-car', payload);
  const { respuestaAsistente, ...changes } = data.result;

  // Resolver duplicación accidental entre USD y ARS si el modelo repite la misma cifra
  if (rate && Number.isFinite(rate) && rate > 0) {
    const { precio, precio_ars } = changes;
    if (precio != null && precio_ars != null && Number(precio) > 0 && precio === precio_ars) {
      if (Number(precio) >= 100_000) {
        changes.precio = Math.round(Number(precio_ars) / rate);
      } else {
        changes.precio_ars = Math.round(Number(precio) * rate);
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
