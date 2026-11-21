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
import { buildCarParsingPrompt } from '../../api/_services/carParsingService.ts';
import { parsedCarSchema } from '../../api/_schemas/carParsingSchemas.ts';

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

it('entrega la vista previa usando un solo proveedor', async () => {
  recognize.mockResolvedValueOnce({ text: 'Ford Ranger XLT', uncertain: true });
  await expect(transcribeAudio({ audioBuffer: Buffer.alloc(3000), context: 'admin', preview: true })).resolves.toBe('Ford Ranger XLT');
  expect(recognize).toHaveBeenCalledTimes(1);
});

it('usa el texto alternativo para la pronunciación y pide confirmar cifras ambiguas', () => {
  const prompt = buildCarParsingPrompt({ text: 'Ford Ranger XLS, cuarenta mil kilómetros', alternateText: 'Ford Ranger XLT, catorce mil kilómetros' });
  expect(prompt).toContain('Ford Ranger XLT, catorce mil kilómetros');
  expect(prompt).toContain('pedí confirmación en respuestaAsistente');
});

it('normaliza pick-up y conserva otros campos si el tipo sugerido es ambiguo', () => {
  const draft = { marca: 'Ford', kilometros: 45000, respuestaAsistente: 'Listo.' };
  expect(parsedCarSchema.parse({ ...draft, tipo_vehiculo: 'Pick-up' }).tipo_vehiculo).toBe('camioneta');
  expect(parsedCarSchema.parse({ ...draft, tipo_vehiculo: 'SUV compacto' })).toEqual({ ...draft, tipo_vehiculo: null });
});
