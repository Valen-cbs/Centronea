/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useVoiceInput } from '../../src/hooks/useVoiceInput.js';

describe('useVoiceInput Hook (Centralized Voice Control & Auto-Scroll)', () => {
  let mockSpeechStrategy;
  let mockTranscriptionService;

  beforeEach(() => {
    vi.clearAllMocks();

    mockSpeechStrategy = {
      startListening: vi.fn(),
      stopListening: vi.fn(),
      abortListening: vi.fn(),
    };

    mockTranscriptionService = {
      getWebSpeech: () => mockSpeechStrategy,
      transcribe: vi.fn().mockResolvedValue('texto transcripto de prueba'),
    };

    // Asegurar que SpeechRecognition aparezca soportado
    window.SpeechRecognition = vi.fn();
  });

  afterEach(() => {
    delete window.SpeechRecognition;
    vi.restoreAllMocks();
  });

  it('retorna un scrollRef utilizable por defecto si el componente no suministra uno externo', () => {
    const { result } = renderHook(() =>
      useVoiceInput({ transcriptionService: mockTranscriptionService })
    );

    expect(result.current.scrollRef).toBeDefined();
    expect(result.current.scrollRef.current).toBeNull();
  });

  it('desplaza horizontalmente scrollRef (scrollLeft = scrollWidth) al recibir transcripción en vivo', async () => {
    const mockElement = {
      scrollLeft: 0,
      scrollWidth: 450,
      clientWidth: 150,
    };
    const externalScrollRef = { current: mockElement };
    const onTranscript = vi.fn();

    let capturedCallbacks = null;
    mockSpeechStrategy.startListening.mockImplementation((callbacks) => {
      capturedCallbacks = callbacks;
    });

    const { result } = renderHook(() =>
      useVoiceInput({
        scrollRef: externalScrollRef,
        onTranscript,
        transcriptionService: mockTranscriptionService,
      })
    );

    await act(async () => {
      await result.current.startListening('');
    });

    expect(result.current.isListening).toBe(true);
    expect(capturedCallbacks).not.toBeNull();

    // Simular llegada de fragmento de transcripción de voz
    act(() => {
      capturedCallbacks.onTranscript('Toyota Corolla 2022 con 35 mil kilómetros');
    });

    expect(onTranscript).toHaveBeenCalledWith('Toyota Corolla 2022 con 35 mil kilómetros', false);

    // Esperar al ciclo de requestAnimationFrame / setTimeout
    await new Promise((resolve) => setTimeout(resolve, 30));

    // El scroll horizontal del elemento debe haberse desplazado hasta el final activo
    expect(mockElement.scrollLeft).toBe(450);
  });

  it('desplaza horizontalmente scrollRef cuando stopListening resuelve con texto en vivo', async () => {
    const mockElement = {
      scrollLeft: 0,
      scrollWidth: 320,
    };
    const externalScrollRef = { current: mockElement };
    const onTranscript = vi.fn();

    let capturedCallbacks = null;
    mockSpeechStrategy.startListening.mockImplementation((callbacks) => {
      capturedCallbacks = callbacks;
    });

    const { result } = renderHook(() =>
      useVoiceInput({
        scrollRef: externalScrollRef,
        onTranscript,
        transcriptionService: mockTranscriptionService,
      })
    );

    await act(async () => {
      await result.current.startListening('');
    });

    act(() => {
      capturedCallbacks.onTranscript('Fiat Cronos 1.3');
    });

    mockElement.scrollLeft = 0; // Resetear para verificar llamada en stopListening

    await act(async () => {
      await result.current.stopListening(true);
    });

    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(mockElement.scrollLeft).toBe(320);
    expect(result.current.isListening).toBe(false);
  });

  it('cancela la escucha inmediatamente con cancelListening sin llamar a la IA', async () => {
    const onCancel = vi.fn();
    const { result } = renderHook(() =>
      useVoiceInput({
        onCancel,
        transcriptionService: mockTranscriptionService,
      })
    );

    await act(async () => {
      await result.current.startListening('texto previo');
    });

    act(() => {
      result.current.cancelListening();
    });

    expect(result.current.isListening).toBe(false);
    expect(mockSpeechStrategy.abortListening).toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledWith('texto previo');
  });
});
