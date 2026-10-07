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

  it('hace fallback a transcriptionService con el audio grabado si WebSpeech no produce texto', async () => {
    const onTranscript = vi.fn();
    const fakeAudioBlob = new Blob([new Uint8Array(1024)], { type: 'audio/webm' });
    const mockRecorder = {
      isRecording: vi.fn().mockReturnValue(true),
      start: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(fakeAudioBlob),
      releaseHardware: vi.fn(),
      cancel: vi.fn(),
    };

    mockTranscriptionService.transcribe.mockResolvedValueOnce('Toyota Hilux 2024 4x4');

    const { result } = renderHook(() =>
      useVoiceInput({
        recorder: mockRecorder,
        transcriptionService: mockTranscriptionService,
        onTranscript,
      })
    );

    await act(async () => {
      await result.current.startListening('');
    });

    expect(result.current.isListening).toBe(true);
    expect(mockRecorder.start).toHaveBeenCalled();

    // Esperar al menos 450ms para superar el umbral de click accidental
    await new Promise((resolve) => setTimeout(resolve, 450));

    await act(async () => {
      await result.current.stopListening(true);
    });

    expect(mockRecorder.stop).toHaveBeenCalled();
    expect(mockTranscriptionService.transcribe).toHaveBeenCalledWith(fakeAudioBlob);
    expect(onTranscript).toHaveBeenCalledWith('Toyota Hilux 2024 4x4', true);
    expect(result.current.isListening).toBe(false);
    expect(result.current.errorMessage).toBe('');
  });

  it('muestra mensaje descriptivo de bloqueo si el micrófono es denegado y WebSpeech no está disponible', async () => {
    const mockRecorder = {
      isRecording: vi.fn().mockReturnValue(false),
      start: vi.fn().mockRejectedValue(new Error('Permission denied (NotAllowedError)')),
      stop: vi.fn().mockResolvedValue(null),
      releaseHardware: vi.fn(),
      cancel: vi.fn(),
    };

    const serviceWithoutWebSpeech = {
      getWebSpeech: () => null,
      transcribe: vi.fn(),
    };

    const { result } = renderHook(() =>
      useVoiceInput({
        recorder: mockRecorder,
        transcriptionService: serviceWithoutWebSpeech,
      })
    );

    await act(async () => {
      await result.current.startListening('');
    });

    expect(result.current.isListening).toBe(false);
    expect(result.current.errorMessage).toContain('bloqueado');
  });

  it('muestra mensaje de reintento si la transcripción de IA detecta solo silencio', async () => {
    const fakeAudioBlob = new Blob([new Uint8Array(1024)], { type: 'audio/webm' });
    const mockRecorder = {
      isRecording: vi.fn().mockReturnValue(true),
      start: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(fakeAudioBlob),
      releaseHardware: vi.fn(),
      cancel: vi.fn(),
    };

    mockTranscriptionService.transcribe.mockResolvedValueOnce('SILENCE');

    const { result } = renderHook(() =>
      useVoiceInput({
        recorder: mockRecorder,
        transcriptionService: mockTranscriptionService,
      })
    );

    await act(async () => {
      await result.current.startListening('');
    });

    await new Promise((resolve) => setTimeout(resolve, 450));

    await act(async () => {
      await result.current.stopListening(true);
    });

    expect(result.current.isListening).toBe(false);
    expect(result.current.errorMessage).toBe('No pudimos detectar voz. Por favor intentá hablar de nuevo.');
  });

  it('muestra mensaje amigable si el servicio de transcripción falla con error de red o servidor', async () => {
    const fakeAudioBlob = new Blob([new Uint8Array(1024)], { type: 'audio/webm' });
    const mockRecorder = {
      isRecording: vi.fn().mockReturnValue(true),
      start: vi.fn().mockResolvedValue(null),
      stop: vi.fn().mockResolvedValue(fakeAudioBlob),
      releaseHardware: vi.fn(),
      cancel: vi.fn(),
    };

    mockTranscriptionService.transcribe.mockRejectedValueOnce(new Error('Network error 503'));

    const { result } = renderHook(() =>
      useVoiceInput({
        recorder: mockRecorder,
        transcriptionService: mockTranscriptionService,
      })
    );

    await act(async () => {
      await result.current.startListening('');
    });

    await new Promise((resolve) => setTimeout(resolve, 450));

    await act(async () => {
      await result.current.stopListening(true);
    });

    expect(result.current.isListening).toBe(false);
    expect(result.current.errorMessage).toBe('No pudimos procesar el audio. Por favor intentá de nuevo.');
  });
});

