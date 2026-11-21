import { afterEach, expect, it, vi } from 'vitest';

const { recognize } = vi.hoisted(() => ({ recognize: vi.fn() }));
vi.mock('../../api/_services/aiModelRegistry.ts', () => ({
  getProviderKey: () => 'test-key',
  transcribeWithModel: recognize,
}));
vi.mock('../../api/_services/aiUsageService.ts', () => ({
  beginAiAttempt: () => ({ finish: vi.fn(), usage: vi.fn() }),
}));

import { transcribeAudio } from '../../api/_services/transcriptionService.ts';
import { parsedCarSchema, parseRequestSchema } from '../../api/_schemas/carParsingSchemas.ts';
import transcribe from '../../api/transcribe.ts';
import { createApiResponse, invokeApiRoute } from '../helpers/http.ts';

afterEach(() => recognize.mockReset());

it('consulta un respaldo cuando el audio final se reconoció con baja confianza', async () => {
  recognize.mockResolvedValueOnce({ text: 'Fort Rangel', uncertain: true })
    .mockResolvedValueOnce({ text: 'Ford Ranger XLT, cuarenta mil kilómetros.' });
  const result = await transcribeAudio({ audioBuffer: Buffer.alloc(3000), mimeType: 'audio/wav',
    context: 'admin', vocabulary: 'Ford Ranger XLT' });
  expect(result).toBe('Ford Ranger XLT, cuarenta mil kilómetros.');
  expect(recognize).toHaveBeenCalledTimes(2);
  expect(recognize.mock.calls[0][2].prompt).toContain('Ford Ranger XLT');
});

it('rechaza una vista previa de una pestaña anterior sin consumir el proveedor', async () => {
  const response = await invokeApiRoute(transcribe, {
    method: 'POST',
    headers: {},
    query: { preview: '1' },
    body: { audio: 'AAAA' },
  }, createApiResponse());
  expect(response.statusCode).toBe(410);
  expect(response.headers['Cache-Control']).toBe('no-store');
  expect(recognize).not.toHaveBeenCalled();
});

it('admite la solicitud de un cliente anterior y conserva solamente el texto confirmado', () => {
  const text = 'Ford Ranger XLS, cuarenta mil kilómetros';
  const request = parseRequestSchema.parse({ text, inputMode: 'voice', alternateText: 'Ford Ranger XLT, catorce mil kilómetros' });
  expect(request).toEqual({ text, inputMode: 'voice', currentState: {} });
});

it('normaliza pick-up y conserva otros campos si el tipo sugerido es ambiguo', () => {
  const draft = { marca: 'Ford', kilometros: 45000, respuestaAsistente: 'Listo.' };
  expect(parsedCarSchema.parse({ ...draft, tipo_vehiculo: 'Pick-up' }).tipo_vehiculo).toBe('camioneta');
  expect(parsedCarSchema.parse({ ...draft, tipo_vehiculo: 'SUV compacto' })).toEqual({ ...draft, tipo_vehiculo: null });
});
