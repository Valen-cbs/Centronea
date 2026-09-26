/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useChatAgent, INITIAL_MESSAGE } from '../../src/hooks/useChatAgent.js';
import { chatApi } from '../../src/lib/apiClient.js';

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

    chatApi.streamChat.mockResolvedValueOnce({
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('Excelente camioneta'));
          controller.close();
        },
      }),
    });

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
    const { result, rerender } = renderHook(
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
      chatApi.streamChat.mockReturnValue(new Promise(() => {}));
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

    chatApi.streamChat.mockRejectedValue(new Error('Network offline'));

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
    chatApi.streamChat.mockRejectedValueOnce(new Error('503 Service Unavailable'));

    await act(async () => {
      await result.current.handleSendMessage('Consulta de precio');
    });

    expect(result.current.errorFallback).toBe(true);
    expect(result.current.messages).toHaveLength(3); // init-1 + user + fallback assistant
    errorSpy.mockRestore();

    // Segundo intento vía regenerateLastResponse: simular stream exitoso
    const fakeStream = {
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('El precio es 15.000 USD'));
          controller.close();
        },
      }),
    };
    chatApi.streamChat.mockResolvedValueOnce(fakeStream);

    await act(async () => {
      await result.current.regenerateLastResponse();
    });

    expect(result.current.isLoading).toBe(false);
    expect(chatApi.streamChat).toHaveBeenCalledTimes(2);
  });
});

