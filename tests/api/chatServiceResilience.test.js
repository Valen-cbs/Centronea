import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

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
  rememberData: (_ns, _key, producer) => producer(),
  invalidateData: vi.fn(),
  resetDataCacheForTests: vi.fn(),
}));

import { processChatStream, ChatServiceError } from '../../api/_services/chatService.js';

describe('chatServiceResilience - Timeouts, Fallbacks y Modo Live Speech Sanitization', () => {
  const sampleMessages = [{ role: 'user', content: '¿Qué autos tienen?' }];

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
      expect(err).toBeInstanceOf(ChatServiceError);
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

  it('limpia enlaces markdown y llamadas a la acción visuales en mensajes previos cuando mode="live"', async () => {
    deps.models.mockReturnValue([{ name: 'voice-model', model: {} }]);
    deps.streamText.mockReturnValue({
      textStream: (async function* () {
        yield 'Perfecto.';
      })(),
    });

    const historyWithVisuals = [
      { role: 'user', content: 'Quiero ver la camioneta' },
      {
        role: 'assistant',
        content: 'Tenemos una Toyota Hilux 2022. [Ver ficha técnica](https://centronea.com/auto/123) - hacé clic para ver el auto.',
      },
      { role: 'user', content: '¿Aceptan permuta?' },
    ];

    const result = await processChatStream(historyWithVisuals, { isLive: true });
    await result.iterator.return?.();

    const passedMessages = deps.streamText.mock.calls[0][0].messages;
    const sanitizedAssistantMsg = passedMessages.find((m) => m.role === 'assistant');

    // En modo Live debe haber eliminado [Ver ficha técnica](...) y "hacé clic para ver el auto" para evitar pronunciaciones robotizadas
    expect(sanitizedAssistantMsg.content).not.toContain('http');
    expect(sanitizedAssistantMsg.content).not.toContain('[Ver ficha');
    expect(sanitizedAssistantMsg.content).not.toContain('hacé clic');
    expect(sanitizedAssistantMsg.content).toContain('Toyota Hilux 2022');
  });
});
