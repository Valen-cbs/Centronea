/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useChatAgent, INITIAL_MESSAGE } from '../../src/hooks/useChatAgent.js';
import { chatApi } from '../../src/lib/apiClient.js';
import type { ActiveCar } from '../../src/lib/activeCarContext.js';

vi.mock('../../src/lib/apiClient.js', () => ({
  chatApi: {
    streamChat: vi.fn(),
  },
}));

describe('useChatAgent Hook (State machine, Cancellation, Streaming Lifecycle)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('initializes with default INITIAL_MESSAGE and empty input', () => {
    const { result } = renderHook(() => useChatAgent(true));

    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]).toEqual(INITIAL_MESSAGE);
    expect(result.current.input).toBe('');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.errorFallback).toBe(false);
  });

  it('updates input value via setInput', () => {
    const { result } = renderHook(() => useChatAgent(true));

    act(() => {
      result.current.setInput('¿Tienen financiamiento?');
    });

    expect(result.current.input).toBe('¿Tienen financiamiento?');
  });

  it('mantiene el texto escrito o dictado que excede el límite y evita enviarlo', async () => {
    const { result } = renderHook(() => useChatAgent(true));
    const long = 'a'.repeat(2501);
    act(() => result.current.setInput(long));
    await act(async () => result.current.handleSendMessage());
    expect(result.current.input).toBe(long);
    expect(result.current.inputError).toContain('2.500');
    act(() => result.current.setInput(''));
    await act(async () => result.current.handleSendMessage(long, 'voice'));
    expect(result.current.input).toBe(long);
    expect(result.current.messages).toHaveLength(1);
    expect(chatApi.streamChat).not.toHaveBeenCalled();
  });

  it('persiste el turno al enviar y al finalizar, sin escribir cada fragmento', async () => {
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    const stream = Promise.withResolvers<ReadableStreamDefaultController<Uint8Array>>();
    vi.mocked(chatApi.streamChat).mockResolvedValueOnce(new Response(new ReadableStream<Uint8Array>({
      start: stream.resolve,
    })));
    const { result } = renderHook(() => useChatAgent(true));
    const writer = await stream.promise;
    const text = new TextEncoder();
    let sending: Promise<void> | undefined;
    act(() => { sending = result.current.handleSendMessage('Una consulta'); });
    writer.enqueue(text.encode('Primera parte'));
    await waitFor(() => expect(result.current.messages.at(-1)?.content).toBe('Primera parte'));
    expect(writes).toHaveBeenCalledOnce();
    await act(async () => {
      writer.enqueue(text.encode(' y final.'));
      writer.close();
      await sending;
    });
    expect(result.current.messages.at(-1)?.content).toBe('Primera parte y final.');
    expect(writes).toHaveBeenCalledTimes(2);
  });

  it('muestra una respuesta recibida de golpe por partes y conserva el texto completo', async () => {
    const answer = 'Hay vehículos disponibles para coordinar una visita. '.repeat(8).trim();
    vi.mocked(chatApi.streamChat).mockResolvedValueOnce(new Response(answer));
    const { result } = renderHook(() => useChatAgent(true));

    act(() => { void result.current.handleSendMessage('¿Qué opciones hay?'); });

    await waitFor(() => {
      const visible = result.current.messages.at(-1)?.content ?? '';
      expect(visible.length).toBeGreaterThan(0);
      expect(visible.length).toBeLessThan(answer.length);
      expect(answer.startsWith(visible)).toBe(true);
      expect(result.current.isLoading).toBe(true);
    });
    await waitFor(() => {
      expect(result.current.messages.at(-1)?.content).toBe(answer);
      expect(result.current.isLoading).toBe(false);
    }, { timeout: 2000 });
  });

  it('termina de revelar una respuesta larga en seis tandas luego del último fragmento', async () => {
    const answer = 'Quedan varias opciones. '.repeat(80);
    vi.mocked(chatApi.streamChat).mockResolvedValueOnce(new Response(answer));
    const { result } = renderHook(() => useChatAgent(true));
    vi.useFakeTimers();
    try {
      await act(async () => { void result.current.handleSendMessage('Consulta larga'); });
      expect(result.current.messages.at(-1)?.content.length).toBeLessThan(answer.length);
      expect(result.current.isLoading).toBe(true);
      await act(async () => { await vi.advanceTimersByTimeAsync(192); });
      expect(result.current.messages.at(-1)?.content).toBe(answer);
      expect(result.current.isLoading).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('resets chat to INITIAL_MESSAGE when resetChat is invoked', () => {
    const { result } = renderHook(() => useChatAgent(true));

    act(() => {
      result.current.setInput('Consulta');
    });

    act(() => {
      result.current.resetChat();
    });

    expect(result.current.messages).toEqual([INITIAL_MESSAGE]);
    expect(result.current.input).toBe('');
    expect(result.current.isLoading).toBe(false);
  });

  it('initializes with contextual greeting and includes currentCarId when activeCar is passed', async () => {
    const activeCar = {
      id: 'car-abc-123',
      marca: 'Toyota',
      modelo: 'Hilux',
      anio: 2023,
    };

    const { result } = renderHook(() => useChatAgent(true, activeCar));

    expect(result.current.messages[0].content).toContain('Toyota Hilux 2023');

    vi.mocked(chatApi.streamChat).mockResolvedValueOnce(new Response('Excelente camioneta'));

    await act(async () => {
      await result.current.handleSendMessage('¿Qué auto es este?');
    });

    expect(chatApi.streamChat).toHaveBeenCalledWith(
      expect.objectContaining({
        currentCarId: 'car-abc-123',
      })
    );
  });

  it('updates greeting when activeCar changes before user sends any message', () => {
    const { result, rerender } = renderHook<ReturnType<typeof useChatAgent>, { activeCar: ActiveCar | null }>(
      ({ activeCar }) => useChatAgent(true, activeCar),
      { initialProps: { activeCar: null } }
    );

    expect(result.current.messages[0]).toEqual(INITIAL_MESSAGE);

    rerender({
      activeCar: { id: 'car-999', marca: 'Ford', modelo: 'Ranger', anio: 2024 },
    });

    expect(result.current.messages[0].content).toContain('Ford Ranger 2024');
  });

  it('cancelResponse aborts active stream, resets isLoading and removes empty placeholder message', () => {
    const { result } = renderHook(() => useChatAgent(true));

    // Simular que el asistente estaba pensando (mensaje vacío agregado)
    act(() => {
      // Iniciar envío falso sin resolver el stream
      vi.mocked(chatApi.streamChat).mockReturnValue(new Promise(() => {}));
      result.current.handleSendMessage('Hola');
    });

    expect(result.current.isLoading).toBe(true);

    act(() => {
      result.current.cancelResponse();
    });

    expect(result.current.isLoading).toBe(false);
    // El mensaje de usuario se mantiene, pero el placeholder vacío del asistente se remueve
    const lastMsg = result.current.messages[result.current.messages.length - 1];
    expect(lastMsg.role).toBe('user');
    expect(lastMsg.content).toBe('Hola');
  });

  it('activa errorFallback y muestra derivación a WhatsApp cuando streamChat rechaza por fallo de red', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderHook(() => useChatAgent(true));

    vi.mocked(chatApi.streamChat).mockRejectedValue(new Error('Network offline'));

    await act(async () => {
      await result.current.handleSendMessage('¿Tienen Hilux?');
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.errorFallback).toBe(true);

    const lastMsg = result.current.messages[result.current.messages.length - 1];
    expect(lastMsg.role).toBe('assistant');
    expect(lastMsg.content).toContain('WhatsApp');
    expect(lastMsg.content).toContain('equipo de ventas humano');
    errorSpy.mockRestore();
  });

  it('regenerateLastResponse vuelve a solicitar la respuesta descartando el turno fallido anterior', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderHook(() => useChatAgent(true));

    // Primer intento: falla
    vi.mocked(chatApi.streamChat).mockRejectedValueOnce(new Error('503 Service Unavailable'));

    await act(async () => {
      await result.current.handleSendMessage('Consulta de precio');
    });

    expect(result.current.errorFallback).toBe(true);
    expect(result.current.messages).toHaveLength(3); // init-1 + user + fallback assistant
    errorSpy.mockRestore();

    // Segundo intento vía regenerateLastResponse: simular stream exitoso
    vi.mocked(chatApi.streamChat).mockResolvedValueOnce(new Response('El precio es 15.000 USD'));

    await act(async () => {
      await result.current.regenerateLastResponse();
    });

    expect(result.current.isLoading).toBe(false);
    expect(chatApi.streamChat).toHaveBeenCalledTimes(2);
  });
});

