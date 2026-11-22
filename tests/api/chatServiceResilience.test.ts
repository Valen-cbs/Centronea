import { describe, it, assert, expect, vi, beforeEach, afterEach } from 'vitest';

const deps = vi.hoisted(() => ({
  streamText: vi.fn(),
  getExchangeRate: vi.fn(),
  cars: vi.fn(),
  config: vi.fn(),
  models: vi.fn(),
}));

vi.mock('ai', () => ({ streamText: deps.streamText }));
vi.mock('../../api/_services/configService.js', () => ({ getExchangeRate: deps.getExchangeRate }));
vi.mock('../../api/_repositories/autosRepository.js', () => ({ getAllAvailableCarsForAgent: deps.cars }));
vi.mock('../../api/_repositories/configRepository.js', () => ({ getConfigValue: deps.config }));
vi.mock('../../api/_services/aiModelRegistry.js', () => ({ getCandidateModels: deps.models }));
vi.mock('../../api/_lib/dataCache.js', () => ({
  rememberData: <T>(_ns: string, _key: object, producer: () => Promise<T>) => producer(),
  invalidateData: vi.fn(),
  resetDataCacheForTests: vi.fn(),
}));

import { processChatStream, ChatServiceError } from '../../api/_services/chatService.js';

describe('chatServiceResilience - Timeouts y Fallbacks', () => {
  const sampleMessages: Parameters<typeof processChatStream>[0] = [{ role: 'user', content: '¿Qué autos tienen?' }];

  beforeEach(() => {
    for (const mock of Object.values(deps)) mock.mockReset();
    deps.getExchangeRate.mockResolvedValue(1500);
    deps.cars.mockResolvedValue([]);
    deps.config.mockResolvedValue(null);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('salta al segundo modelo candidato si el primero no emite tokens y rechaza con aborto', async () => {
    deps.models.mockReturnValue([
      { name: 'gemini-2.0-flash', model: {} },
      { name: 'groq-fallback', model: {} },
    ]);

    // Modelo 1: arroja error de cuota o rate limit
    deps.streamText
      .mockImplementationOnce(() => {
        throw new Error('429 ResourceExhausted');
      })
      // Modelo 2: responde con stream exitoso
      .mockReturnValueOnce({
        textStream: (async function* () {
          yield 'Tenemos varios modelos.';
        })(),
      });

    const result = await processChatStream(sampleMessages);

    expect(result.successfulModelName).toBe('groq-fallback');
    expect(result.firstChunk).toBe('Tenemos varios modelos.');
    expect(deps.streamText).toHaveBeenCalledTimes(2);
  });

  it('lanza ChatServiceError 503 con fallbackToWhatsApp: true si todos los modelos candidatos fallan', async () => {
    deps.models.mockReturnValue([
      { name: 'model-a', model: {} },
      { name: 'model-b', model: {} },
    ]);

    deps.streamText.mockImplementation(() => {
      throw new Error('503 All AI models down');
    });

    try {
      await processChatStream(sampleMessages);
      expect.unreachable('Debería haber lanzado un ChatServiceError');
    } catch (err) {
      assert.instanceOf(err, ChatServiceError);
      expect(err.status).toBe(503);
      expect(err.fallbackToWhatsApp).toBe(true);
      expect(err.message).toContain('WhatsApp');
    }
  });

  it('lanza ChatServiceError 503 si no hay ningún modelo configurado en el registry', async () => {
    deps.models.mockReturnValue([]);

    await expect(processChatStream(sampleMessages)).rejects.toMatchObject({
      status: 503,
      fallbackToWhatsApp: true,
    });
  });

});
