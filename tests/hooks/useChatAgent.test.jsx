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
});
