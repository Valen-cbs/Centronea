import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const deps = vi.hoisted(() => ({ streamText: vi.fn(), cars: vi.fn(), config: vi.fn(), models: vi.fn() }));
vi.mock('ai', () => ({ streamText: deps.streamText }));
vi.mock('../../api/_repositories/autosRepository.js', () => ({ getAgentInventorySnapshot: deps.cars }));
vi.mock('../../api/_repositories/configRepository.js', () => ({ getConfigValue: deps.config }));
vi.mock('../../api/_services/aiModelRegistry.js', () => ({ getCandidateModels: deps.models }));
// El caché es transparente en tests: siempre invoca al producer para aislar el comportamiento del repositorio.
vi.mock('../../api/_lib/dataCache.js', () => ({
  rememberData: <T>(_ns: string, _key: object, producer: () => Promise<T>) => producer(),
  invalidateData: vi.fn(),
  resetDataCacheForTests: vi.fn(),
}));
import { AVAILABLE_STOCK_QUESTION } from '../../shared/chatLimits.js';
import { generalChatQuestions, vehicleChatQuestion } from '../../shared/chatQuestions.js';
import { CHAT_PRESET_CONFIG_KEY } from '../../api/_lib/chatPresetReply.js';
import { processChatStream } from '../../api/_services/chatService.js';
const messages: Parameters<typeof processChatStream>[0] = [{ role: 'user', content: '¿Qué datos tienen de la Ford Ranger?' }];
const presetReplies = {
  stock: 'Estas son algunas opciones.', stockEmpty: 'Catálogo vacío.', stockNoHighlights: 'Podés consultar el catálogo.', stockFollowUp: '¿Qué buscás?',
  financing: 'Consultá las condiciones de financiación.', warranty: 'Revisá la documentación de cada auto.', tradeIn: 'Podemos tasar tu usado.',
  vehiclePriceUnavailable: 'Precio a consultar.', vehicleFinancing: 'Consultá por financiación para esta unidad.',
  vehicleFinancingPublished: 'Condiciones por confirmar en la agencia.', vehicleTradeIn: 'Traé tu usado para la tasación.',
  vehicleVisit: 'Podés coordinar una visita.', vehicleWarranty: 'La garantía se confirma en la agencia.',
  vehicleUnavailable: 'No pude verificar que siga disponible.',
};

function loadPresets() {
  deps.config.mockImplementation(async key => key === CHAT_PRESET_CONFIG_KEY ? JSON.stringify(presetReplies) : null);
}
beforeEach(() => {
  for (const mock of Object.values(deps)) mock.mockReset();
  deps.cars.mockResolvedValue({ rate: 1500, cars: [] }); deps.config.mockResolvedValue(null);
  deps.models.mockReturnValue([{ name: 'first', provider: 'groq', model: {} }, { name: 'second', provider: 'google', model: {} }]);
  vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });
it('falls back on an empty stream and supplies the installed SDK output token limit', async () => {
  deps.streamText.mockReturnValueOnce({ textStream: (async function*(){})() })
    .mockReturnValueOnce({ textStream: (async function*(){ yield 'Hola'; yield ' mundo'; })() });
  const result = await processChatStream(messages);
  expect(result.successfulModelName).toBe('second'); expect(result.firstChunk).toBe('Hola');
  expect((await result.iterator.next()).value).toBe(' mundo');
  expect(deps.streamText.mock.calls[1][0].maxOutputTokens).toBe(600);
  expect(deps.streamText.mock.calls[1][0].maxTokens).toBeUndefined();
});
it('refuses to present an empty inventory when the database failed', async () => {
  deps.cars.mockRejectedValue(new Error('database offline'));
  await expect(processChatStream(messages)).rejects.toMatchObject({ status: 503 });
  expect(deps.streamText).not.toHaveBeenCalled();
});
it('propagates disconnects and does not call a second provider after cancellation', async () => {
  const controller = new AbortController();
  const close = vi.fn().mockResolvedValue({ done: true });
  deps.streamText.mockImplementation(() => ({ textStream: { [Symbol.asyncIterator]: () => ({ next: () => new Promise(() => {}), return: close }) } }));
  const pending = processChatStream(messages, { signal: controller.signal });
  await vi.waitFor(() => expect(deps.streamText).toHaveBeenCalledOnce());
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(close).toHaveBeenCalledOnce(); expect(deps.streamText).toHaveBeenCalledOnce();
});
it('reads inventory again on the next conversation request', async () => {
  deps.streamText.mockImplementation(() => ({ textStream: (async function*(){ yield 'Hola'; })() }));
  const first = await processChatStream(messages); await first.iterator.return?.();
  const second = await processChatStream(messages); await second.iterator.return?.();
  expect(deps.cars).toHaveBeenCalledTimes(2);
});

it('starts the next model without waiting for the failed stream to close', async () => {
  const close = vi.fn(() => new Promise(() => {}));
  deps.streamText.mockReturnValueOnce({ textStream: {
    [Symbol.asyncIterator]: () => ({ next: async () => ({ done: true }), return: close }),
  } }).mockReturnValueOnce({ textStream: (async function* () { yield 'Hola'; })() });

  const result = await processChatStream(messages);

  expect(result.firstChunk).toBe('Hola');
  expect(close).toHaveBeenCalledOnce();
  await result.iterator.return?.();
});

it('reports a provider error after partial text even when the SDK ends the text stream normally', async () => {
  const failure = new Error('provider disconnected');
  deps.streamText.mockImplementationOnce(({ onError }) => ({ textStream: (async function* () {
    yield 'La unidad';
    onError({ error: failure });
  })() }));
  const result = await processChatStream(messages);
  expect(result.firstChunk).toBe('La unidad');
  await expect(result.iterator.next()).rejects.toBe(failure);
  expect(deps.streamText).toHaveBeenCalledOnce();
  await result.iterator.return?.();
});

it('cancels a stalled stream after the first chunk without waiting for provider cleanup', async () => {
  const controller = new AbortController();
  const close = vi.fn(() => new Promise(() => {}));
  deps.streamText.mockReturnValueOnce({ textStream: { [Symbol.asyncIterator]: () => ({
    next: vi.fn().mockResolvedValueOnce({ value: 'La unidad', done: false }).mockReturnValue(new Promise(() => {})),
    return: close,
  }) } });
  const result = await processChatStream(messages, { signal: controller.signal });
  const next = result.iterator.next();
  controller.abort();
  await expect(next).rejects.toMatchObject({ name: 'AbortError' });
  await result.iterator.return?.();
  expect(close).toHaveBeenCalledOnce();
});

it('opens a backup on a slow first turn and cancels the primary once the backup sends text', async () => {
  vi.useFakeTimers();
  const close = vi.fn().mockResolvedValue({ done: true });
  deps.streamText.mockReturnValueOnce({ textStream: {
    [Symbol.asyncIterator]: () => ({ next: () => new Promise(() => {}), return: close }),
  } }).mockReturnValueOnce({ textStream: (async function* () { yield ' '; yield 'Tenemos una Ranger'; yield ' disponible.'; })() });

  const pending = processChatStream(messages);
  await vi.advanceTimersByTimeAsync(1099);
  expect(deps.streamText).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1);
  const result = await pending;

  expect(result.successfulModelName).toBe('second');
  expect(result.firstChunk.trim()).toBe('Tenemos una Ranger');
  expect((await result.iterator.next()).value).toBe(' disponible.');
  expect(deps.streamText.mock.calls[0][0].abortSignal.aborted).toBe(true);
  expect(close).toHaveBeenCalledOnce();
  await result.iterator.return?.();
});

it('keeps the primary stream when the backup fails first', async () => {
  vi.useFakeTimers();
  deps.streamText.mockReturnValueOnce({ textStream: (async function* () {
    await new Promise(resolve => setTimeout(resolve, 1300));
    yield 'Te puedo ayudar con la Ranger.';
  })() }).mockImplementationOnce(() => { throw new Error('Backup offline'); });

  const pending = processChatStream(messages);
  await vi.advanceTimersByTimeAsync(1300);
  const result = await pending;

  expect(result.successfulModelName).toBe('first');
  expect(deps.streamText.mock.calls[0][0].abortSignal.aborted).toBe(false);
  await result.iterator.return?.();
});

it('answers a fast first turn without starting the backup', async () => {
  vi.useFakeTimers();
  deps.streamText.mockReturnValueOnce({ textStream: (async function* () { yield 'Te puedo ayudar con la Ranger.'; })() });
  const result = await processChatStream(messages);
  await vi.advanceTimersByTimeAsync(4500);
  expect(deps.streamText).toHaveBeenCalledOnce();
  expect(result.successfulModelName).toBe('first');
  await result.iterator.return?.();
});

it('cancels both attempts when a slow first turn is stopped', async () => {
  vi.useFakeTimers();
  const controller = new AbortController();
  const close = vi.fn().mockResolvedValue({ done: true });
  deps.streamText.mockImplementation(() => ({ textStream: {
    [Symbol.asyncIterator]: () => ({ next: () => new Promise(() => {}), return: close }),
  } }));

  const pending = processChatStream(messages, { signal: controller.signal });
  const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  await vi.advanceTimersByTimeAsync(1100);
  expect(deps.streamText).toHaveBeenCalledTimes(2);
  controller.abort();

  await rejected;
  expect(close).toHaveBeenCalledTimes(2);
});

it('answers a standalone greeting without loading inventory or contacting a model', async () => {
  const result = await processChatStream([{ role: 'user', content: '¡Buenas tardes!' }]);
  expect(result.firstChunk).toContain('¿Cómo te puedo ayudar?');
  expect(deps.cars).not.toHaveBeenCalled();
  expect(deps.models).not.toHaveBeenCalled();
  expect(deps.streamText).not.toHaveBeenCalled();
});

it('uses the full chat when a greeting contains a vehicle question', async () => {
  deps.streamText.mockReturnValueOnce({ textStream: (async function* () { yield 'Respondí sobre la Ranger.'; })() });
  const result = await processChatStream([{ role: 'user', content: 'Hola, ¿qué autos Ford Ranger tienen?' }]);
  expect(result.successfulModelName).toBe('first');
  expect(deps.cars).toHaveBeenCalledOnce();
  await result.iterator.return?.();
});

it('includes the complete available stock in prompt inventory so AI knows every car', async () => {
  const allCars = Array.from({ length: 40 }, (_, i) => ({
    id: `car-${i}`,
    marca: 'Marca',
    modelo: `Modelo-${i}`,
    anio: 2020 + (i % 4),
    precio: 10000 + i * 500,
    precio_ars: null,
    kilometros: i * 1000,
    estado: 'Usado',
    foto_principal: `https://foto/${i}.webp`,
  }));
  deps.cars.mockResolvedValue({ rate: 1500, cars: allCars });
  deps.streamText.mockImplementation(() => ({ textStream: (async function*(){ yield 'Ok'; })() }));

  // Chat estándar: incluye todos los autos (sin omitir ninguno)
  const chatStream = await processChatStream(messages);
  await chatStream.iterator.return?.();
  const standardSystemPrompt = deps.streamText.mock.calls[0][0].system;
  expect(standardSystemPrompt).toContain('Modelo-0');
  expect(standardSystemPrompt).toContain('Modelo-39');

});


it.each([AVAILABLE_STOCK_QUESTION, '¿Qué autos tienen disponibles?'])('answers "%s" from the catalog without waiting for the guide or a model', async (question) => {
  loadPresets();
  deps.cars.mockResolvedValue({ rate: 1500, cars: [
    { id: 'sample', marca: 'Muestra', modelo: 'Demo', precio_ars: 1000, precio: null },
    { id: 'auto-1', marca: 'Ford', modelo: 'Ranger', anio: 2024, precio_ars: 24_000_000, precio: null, kilometros: 35_000 },
  ] });
  const result = await processChatStream([{ role: 'user', content: question }]);
  expect(result.firstChunk).toContain(presetReplies.stock);
  expect(result.firstChunk).toContain('[Ford Ranger 2024](/auto/auto-1) - USD 16.000 / ARS $24.000.000 (35.000 km)');
  expect(result.firstChunk).not.toContain('/auto/sample');
  expect(result.successfulModelName).toBe('catalog:stock');
  expect((await result.iterator.next()).done).toBe(true);
  expect(deps.config.mock.calls).toEqual([[CHAT_PRESET_CONFIG_KEY]]);
  expect(deps.models).not.toHaveBeenCalled();
  expect(deps.streamText).not.toHaveBeenCalled();
});

it.each(['financing', 'warranty', 'tradeIn'] as const)('reads the %s suggestion from Neon without requesting inventory or a model', async key => {
  loadPresets();
  const question = generalChatQuestions[key].toUpperCase().replace(/[¿?]/g, '');
  const result = await processChatStream([{ role: 'user', content: question }], { inputMode: 'voice' });
  expect(result.firstChunk).toBe(presetReplies[key]);
  expect(result.successfulModelName).toBe(`preset:${key}`);
  expect(deps.cars).not.toHaveBeenCalled();
  expect(deps.models).not.toHaveBeenCalled();
  expect(deps.streamText).not.toHaveBeenCalled();
});

it.each(['vehicleTradeIn', 'vehicleVisit', 'vehicleWarranty'] as const)('reads the %s suggestion for the selected vehicle', async key => {
  loadPresets();
  deps.cars.mockResolvedValue({ rate: 1500, cars: [{ id: 'active', marca: 'Ford', modelo: 'Ranger', precio: 22000, precio_ars: null }] });
  const result = await processChatStream([{ role: 'user', content: vehicleChatQuestion(key, 'Ford Ranger') }], { currentCarId: 'active' });
  expect(result.firstChunk).toBe(presetReplies[key]);
  expect(deps.models).not.toHaveBeenCalled();
});

it('pairs the published price and financing for the selected unit without inventing an exchange rate', async () => {
  loadPresets();
  deps.cars.mockResolvedValue({ rate: null, cars: [
    { id: 'other', marca: 'Ford', modelo: 'Ranger', precio: 26000, precio_ars: null, financiacion_detalle: 'Entrega USD 12.000' },
    { id: 'active', marca: 'Ford', modelo: 'Ranger', precio: 22000, precio_ars: null, financiacion_detalle: 'Entrega USD 10.000' },
  ] });
  const result = await processChatStream([{ role: 'user', content: vehicleChatQuestion('vehiclePrice', 'Ford Ranger') }], { currentCarId: 'active' });
  expect(result.firstChunk).toContain('USD 22.000');
  expect(result.firstChunk).toContain('Entrega USD 10.000');
  expect(result.firstChunk).toContain(presetReplies.vehicleFinancingPublished);
  expect(result.firstChunk).not.toMatch(/ARS|26\.000|12\.000/);
  expect(deps.models).not.toHaveBeenCalled();
});

it('does not quote a vehicle that is absent from the available inventory', async () => {
  loadPresets();
  const result = await processChatStream([{ role: 'user', content: vehicleChatQuestion('vehiclePrice', 'Ford Ranger') }], { currentCarId: 'missing' });
  expect(result.firstChunk).toBe(presetReplies.vehicleUnavailable);
  expect(deps.models).not.toHaveBeenCalled();
});

it('falls back to the ordinary chat when preset configuration cannot be read', async () => {
  deps.config.mockImplementation(async key => {
    if (key === CHAT_PRESET_CONFIG_KEY) throw new Error('read failed');
    return null;
  });
  deps.streamText.mockReturnValueOnce({ textStream: (async function* () { yield 'Respuesta del proveedor'; })() });
  const result = await processChatStream([{ role: 'user', content: generalChatQuestions.financing }]);
  expect(result.firstChunk).toBe('Respuesta del proveedor');
  await result.iterator.return?.();
});

it('keeps conversation context when the stock question follows another turn', async () => {
  deps.streamText.mockReturnValueOnce({ textStream: (async function* () { yield 'Opciones según tu presupuesto'; })() });
  const context = [...messages, { role: 'assistant', content: '¿Qué presupuesto tenés?' },
    { role: 'user', content: AVAILABLE_STOCK_QUESTION }] satisfies typeof messages;
  const result = await processChatStream(context);
  expect(result.successfulModelName).toBe('first');
  expect(deps.streamText).toHaveBeenCalledWith(expect.objectContaining({ messages: context }));
  await result.iterator.return?.();
});
