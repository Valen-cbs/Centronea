import { describe, expect, it } from 'vitest';
import { isEmptyTranscript } from '../../shared/mediaTransport.js';
import { sanitizeParsedCarResult } from '../../api/_services/carParsingService.ts';
import { buildAgentSystemPrompt } from '../../api/_lib/agentPrompt.ts';

describe('transcripción y conocimiento técnico', () => {
  it('descarta las despedidas del transcriptor y conserva correcciones dictadas', () => {
    expect(isEmptyTranscript(' «Gracias por ver el vídeo. » ')).toBe(true);
    expect(isEmptyTranscript('Muchas gracias por mirar este video.')).toBe(true);
    expect(isEmptyTranscript('NO_SPEECH')).toBe(true);
    expect(isEmptyTranscript('Gracias, corregí el modelo a Ford Ranger.')).toBe(false);
  });

  it('mantiene intacto el borrador ante una consulta técnica aunque el modelo proponga campos', () => {
    const result = sanitizeParsedCarResult({ marca: 'Ford', modelo: 'Ranger', anio: 2023,
      estado: 'Usado', descripcion: 'Datos sin verificar', respuestaAsistente: 'Depende de la versión.' },
    1500, '¿Qué motor trae la Ford Ranger 2023?', { marca: 'Toyota', modelo: 'Hilux' });
    expect(result).toEqual({ respuestaAsistente: 'Depende de la versión.' });
  });

  it('distingue una ficha publicada del conocimiento general del modelo', () => {
    const prompt = buildAgentSystemPrompt([{ id: '1', marca: 'Ford', modelo: 'Ranger', anio: 2023,
      combustible: 'Diésel', transmision: 'Manual' }]);
    expect(prompt).toContain('[Ford Ranger 2023](/auto/1)');
    expect(prompt).toContain('referencia técnica');
    expect(prompt).toContain('Los datos publicados o aportados sobre una unidad tienen prioridad');
  });
});
