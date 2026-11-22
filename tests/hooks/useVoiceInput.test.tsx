/**
 * @vitest-environment happy-dom
 */
import { requireTestValue } from '../helpers/requireTestValue.js';
import type { LiveTranscription, TranscriptionService } from '../../src/services/audio/transcriptionService.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useVoiceInput } from '../../src/hooks/useVoiceInput.js';
import { AudioRecorder } from '../../src/services/audio/audioRecorder.js';

describe('useVoiceInput Hook (Centralized Voice Control & Auto-Scroll)', () => {
  const mockSpeechStrategy = {
    startListening: vi.fn<LiveTranscription['startListening']>(),
    stopListening: vi.fn<LiveTranscription['stopListening']>(),
    abortListening: vi.fn<LiveTranscription['abortListening']>(),
  };
  const mockTranscriptionService = {
    getWebSpeech: () => mockSpeechStrategy,
    transcribe: vi.fn<TranscriptionService['transcribe']>(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    mockTranscriptionService.transcribe.mockResolvedValue('texto transcripto de prueba');
    vi.stubGlobal('SpeechRecognition', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const speechCallbacks = (call = 0) =>
    requireTestValue(mockSpeechStrategy.startListening.mock.calls[call]?.[0], 'speech callbacks');

  it('retorna un scrollRef utilizable por defecto si el componente no suministra uno externo', () => {
    const { result } = renderHook(() =>
      useVoiceInput({ transcriptionService: mockTranscriptionService })
    );

    expect(result.current.scrollRef).toBeDefined();
    expect(result.current.scrollRef.current).toBeNull();
  });

  it('detener mientras el permiso está pendiente descarta la captura y el reconocimiento tardíos', async () => {
    const { promise, resolve: grantPermission } = Promise.withResolvers<MediaStream | null>();
    const recorder = {
      start: vi.fn(() => promise), stop: vi.fn().mockResolvedValue(new Blob()),
      cancel: vi.fn(), isRecording: () => false, releaseHardware: vi.fn(),
    };
    const onStop = vi.fn();
    const onTranscript = vi.fn();
    const { result } = renderHook(() => useVoiceInput({ recorder, transcriptionService: mockTranscriptionService, onStop, onTranscript }));
    let starting: ReturnType<typeof result.current.startListening> | undefined;
    await act(async () => { starting = result.current.startListening('texto original'); });
    await act(async () => { await result.current.stopListening(true); });
    await act(async () => { grantPermission(null); await requireTestValue(starting, 'pending recording start'); });
    expect(recorder.cancel).toHaveBeenCalledOnce();
    expect(result.current.isListening).toBe(false);
    expect(result.current.hasLiveTranscription).toBe(false);
    expect(mockSpeechStrategy.startListening).not.toHaveBeenCalled();
    expect(onTranscript).not.toHaveBeenCalled();
    expect(onStop).toHaveBeenCalledOnce();
  });

  it('libera recursos al desmontar sin notificar una cancelación voluntaria al padre', () => {
    const onCancel = vi.fn();
    const onStop = vi.fn();
    const recorder = new AudioRecorder();
    const cancel = vi.spyOn(recorder, 'cancel');
    const { unmount } = renderHook(() => useVoiceInput({ recorder, onCancel, onStop }));
    unmount();
    expect(cancel).toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(onStop).not.toHaveBeenCalled();
  });

  it('desplaza horizontalmente scrollRef (scrollLeft = scrollWidth) al recibir transcripción en vivo', async () => {
    const mockElement = document.createElement('div');
    Object.defineProperty(mockElement, 'scrollWidth', { value: 450 });
    Object.defineProperty(mockElement, 'clientWidth', { value: 150 });
    const externalScrollRef = { current: mockElement };
    const onTranscript = vi.fn();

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

    // Simular llegada de fragmento de transcripción de voz
    act(() => {
      requireTestValue(speechCallbacks().onTranscript, 'onTranscript')('Toyota Corolla 2022 con 35 mil kilómetros');
    });

    expect(onTranscript).toHaveBeenCalledWith('Toyota Corolla 2022 con 35 mil kilómetros', false);

    // Esperar al ciclo de requestAnimationFrame / setTimeout
    await new Promise((resolve) => setTimeout(resolve, 30));

    // El scroll horizontal del elemento debe haberse desplazado hasta el final activo
    expect(mockElement.scrollLeft).toBe(450);
  });

  it('desplaza horizontalmente scrollRef cuando stopListening resuelve con texto en vivo', async () => {
    const mockElement = document.createElement('div');
    Object.defineProperty(mockElement, 'scrollWidth', { value: 320 });
    const externalScrollRef = { current: mockElement };
    const onTranscript = vi.fn();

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
      requireTestValue(speechCallbacks().onTranscript, 'onTranscript')('Fiat Cronos 1.3');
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
    expect(mockTranscriptionService.transcribe).toHaveBeenCalledWith(fakeAudioBlob, { signal: expect.any(AbortSignal) });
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

  it('un error not-allowed del dictado del navegador no cancela el micrófono ni bloquea la IA', async () => {
    const recorder = {
      start: vi.fn().mockResolvedValue(null), cancel: vi.fn(),
      isRecording: () => true, releaseHardware: vi.fn(),
      stop: vi.fn().mockResolvedValue(new Blob([new Uint8Array(1200)])),
    };
    const { result } = renderHook(() =>
      useVoiceInput({ recorder, transcriptionService: mockTranscriptionService, onTranscript: vi.fn() })
    );

    await act(async () => { await result.current.startListening(); });
    act(() => requireTestValue(speechCallbacks().onError, 'onError')({ error: 'not-allowed' }));

    expect(recorder.cancel).not.toHaveBeenCalled();
    expect(result.current.isListening).toBe(true);
    expect(result.current.errorMessage).toBe('');
    expect(result.current.hasLiveTranscription).toBe(false);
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
  it('mantiene la sesión durante los renders de voz y texto y libera el micrófono al desmontar', async () => {
    const recorder = { start: vi.fn().mockResolvedValue(null), cancel: vi.fn(), isRecording: vi.fn().mockReturnValue(true), stop: vi.fn().mockResolvedValue(new Blob()), releaseHardware: vi.fn() };
    const { result, rerender, unmount } = renderHook(() => useVoiceInput({ recorder, transcriptionService: mockTranscriptionService, onTranscript: vi.fn() }));
    await act(async () => result.current.startListening());
    act(() => requireTestValue(speechCallbacks().onSpeechStart, 'onSpeechStart')());
    expect(result.current.isSpeaking).toBe(true);
    act(() => requireTestValue(speechCallbacks().onTranscript, 'onTranscript')('Toyota Corolla'));
    rerender();
    expect(result.current.isListening).toBe(true);
    expect(recorder.cancel).not.toHaveBeenCalled();
    expect(mockSpeechStrategy.abortListening).not.toHaveBeenCalled();
    act(() => requireTestValue(speechCallbacks().onSpeechEnd, 'onSpeechEnd')());
    expect(result.current.isSpeaking).toBe(false);
    unmount();
    expect(recorder.cancel).toHaveBeenCalledOnce();
    expect(mockSpeechStrategy.abortListening).toHaveBeenCalledOnce();
  });

  it('mide la señal del micrófono y cierra el medidor al cancelar', async () => {
    const frame: { tick?: FrameRequestCallback } = {};
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frame.tick = callback; return 1; });
    const close = vi.fn().mockResolvedValue(undefined);
    const disconnect = vi.fn();
    vi.stubGlobal('AudioContext', class {
      resume() { return Promise.resolve(); }
      close = close;
      createMediaStreamSource() { return { connect: vi.fn(), disconnect }; }
      createAnalyser() { return { fftSize: 256, getByteTimeDomainData: (array: Uint8Array) => array.fill(145) }; }
    });
    const recorder = {
      start: vi.fn().mockResolvedValue({ getAudioTracks: vi.fn() }),
      stop: vi.fn().mockResolvedValue(new Blob()), cancel: vi.fn(),
      isRecording: vi.fn().mockReturnValue(true), releaseHardware: vi.fn(),
    };
    const { result } = renderHook(() => useVoiceInput({ recorder, transcriptionService: mockTranscriptionService, monitorAudio: true }));
    await act(async () => result.current.startListening());
    act(() => requireTestValue(frame.tick, 'audio meter frame')(100));
    expect(result.current.audioLevel).toBeGreaterThan(.7);
    expect(result.current.isSpeaking).toBe(true);
    act(() => result.current.cancelListening());
    expect(close).toHaveBeenCalledOnce();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(result.current.audioLevel).toBe(0);
  });

  it('ignores a cancelled transcription after a new session starts without clearing its text', async () => {
    let now = 1000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    vi.spyOn(AudioRecorder, 'isSupported').mockReturnValue(true);
    let recording = false;
    const recorder = {
      start: vi.fn(async () => { recording = true; return null; }),
      stop: vi.fn(async () => { recording = false; return new Blob([new Uint8Array(1200)]); }),
      isRecording: () => recording,
      cancel: vi.fn(() => { recording = false; }),
      releaseHardware: vi.fn(),
    };
    const { promise, resolve: resolveA } = Promise.withResolvers<string>();
    const transcribe = vi.fn<TranscriptionService['transcribe']>().mockReturnValueOnce(promise)
      .mockResolvedValueOnce('texto B');
    const onTranscript = vi.fn();
    const onStop = vi.fn();
    const { result } = renderHook(() => useVoiceInput({ recorder, transcriptionService: { transcribe }, onTranscript, onStop }));
    await act(async () => { await result.current.startListening(); });
    now = 2000;
    let stoppingA: ReturnType<typeof result.current.stopListening> | undefined;
    await act(async () => { stoppingA = result.current.stopListening(true); });
    expect(result.current.isProcessing).toBe(true);
    const signalA = requireTestValue(transcribe.mock.calls[0][1]?.signal, 'current transcription signal');
    act(() => result.current.cancelListening());
    expect(signalA.aborted).toBe(true);
    await act(async () => { await result.current.startListening('prefijo B'); });
    onStop.mockClear();
    await act(async () => { resolveA('texto A cancelado'); await requireTestValue(stoppingA, 'pending recording stop'); });
    expect(onTranscript).not.toHaveBeenCalled();
    expect(onStop).not.toHaveBeenCalled();
    expect(result.current.isListening).toBe(true);
    now = 3000;
    await act(async () => { await result.current.stopListening(); });
    expect(onTranscript).toHaveBeenCalledExactlyOnceWith('prefijo B texto B', false);
  });

  it('ignores delayed WebSpeech callbacks from an older session', async () => {
    const onTranscript = vi.fn();
    const recorder = { start: vi.fn().mockResolvedValue(null), stop: vi.fn().mockResolvedValue(new Blob()), cancel: vi.fn(), isRecording: () => false, releaseHardware: vi.fn() };
    const { result } = renderHook(() => useVoiceInput({ recorder, transcriptionService: mockTranscriptionService, onTranscript }));
    await act(async () => { await result.current.startListening(); });
    act(() => result.current.cancelListening());
    await act(async () => { await result.current.startListening('B'); });
    act(() => {
      requireTestValue(speechCallbacks(0).onTranscript, 'onTranscript')('A');
      requireTestValue(speechCallbacks(0).onError, 'onError')({ error: 'not-allowed' });
      requireTestValue(speechCallbacks(0).onSpeechStart, 'onSpeechStart')();
    });
    expect(onTranscript).not.toHaveBeenCalled();
    expect(result.current.isListening).toBe(true);
    expect(result.current.errorMessage).toBe('');
    act(() => requireTestValue(speechCallbacks(1).onTranscript, 'onTranscript')('actual'));
    expect(onTranscript).toHaveBeenCalledWith('B actual', false);
  });

});

