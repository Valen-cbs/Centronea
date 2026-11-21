import type { RefObject } from 'react';
import type { AudioCapture } from '../services/audio/audioRecorder.js';
import type { LiveTranscription, TranscriptionService } from '../services/audio/transcriptionService.js';
import { readAudioError } from '../services/audio/audioError.js';
import { useVoiceMeter } from './useVoiceMeter.js';
import { useState, useRef, useEffect, useCallback } from 'react';
import { AudioRecorder } from '../services/audio/audioRecorder.js';
import { defaultTranscriptionService } from '../services/audio/transcriptionService.js';
import { isEmptyTranscript } from '../../shared/mediaTransport.js';

const MAX_RECORDING_MS = 120_000;

/**
 * useVoiceInput - Hook de Entrada de Voz (GRASP Controller / Inversión de Dependencias DIP).
 * 
 * Permite a cualquier componente de React (ChatAgent, SearchBar, paneles de administración, etc.)
 * interactuar con el micrófono y el servicio de transcripción de IA mediante una interfaz limpia y declarativa.
 * 
 * Cumple con Open/Closed (OCP) al permitir inyectar estrategias de transcripción o grabadores personalizados.
 * 
 * @param {Object} options
 * @param {boolean} [options.monitorAudio] - Activa el medidor local del micrófono.
 * @param {(text: string, autoSend?: boolean) => void} [options.onTranscript] - Callback al recibir texto transcripto.
 * @param {() => void} [options.onStop] - Callback al finalizar el ciclo de escucha.
 * @param {(originalText: string) => void} [options.onCancel] - Callback al cancelar voluntariamente la escucha sin procesar.
 * @param {AudioRecorder} [options.recorder] - Instancia personalizada del grabador (DIP).
 * @param {TranscriptionService} [options.transcriptionService] - Estrategia de transcripción personalizada (OCP / DIP).
 * @param {RefObject<HTMLElement | null>} [options.scrollRef] - Referencia al input, textarea o ticker container a auto-deslizar horizontalmente mientras se habla.
 */
export function useVoiceInput({
  onTranscript,
  onFinalTranscript,
  onStop,
  onCancel,
  recorder: customRecorder,
  transcriptionService = defaultTranscriptionService,
  scrollRef: externalScrollRef,
  monitorAudio = false,
  transcriptionMode = 'live',
  transcriptionContext,
  vocabulary,
}: {
  onTranscript?: (text: string, autoSend?: boolean) => void;
  onFinalTranscript?: (text: string) => void;
  onStop?: () => void;
  onCancel?: (originalText: string) => void;
  recorder?: AudioCapture;
  transcriptionService?: TranscriptionService;
  scrollRef?: RefObject<HTMLElement | null>;
  monitorAudio?: boolean;
  transcriptionMode?: 'live' | 'recording';
  transcriptionContext?: 'admin';
  vocabulary?: string;
} = {}) {
  const useLiveRecognition = transcriptionMode === 'live';
  const { audioLevel, startMeter, stopMeter } = useVoiceMeter(monitorAudio);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [hasLiveTranscription, setHasLiveTranscription] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRecordingReady, setIsRecordingReady] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  // Auto-scroll horizontal centralizado: mantiene siempre a la vista lo que se va diciendo
  const internalScrollRef = useRef<HTMLElement>(null);
  const targetScrollRef = externalScrollRef || internalScrollRef;

  const scrollToActiveEnd = useCallback(() => {
    if (!targetScrollRef.current) return;
    requestAnimationFrame(() => {
      const el = targetScrollRef?.current;
      if (!el) return;
      try {
        if ('scrollLeft' in el && 'scrollWidth' in el) {
          el.scrollLeft = el.scrollWidth;
        }
      } catch (_) {}
      setTimeout(() => {
        if (el && 'scrollLeft' in el && 'scrollWidth' in el) {
          el.scrollLeft = el.scrollWidth;
        }
      }, 16);
    });
  }, [targetScrollRef]);

  // Refs para callbacks: evitan closures stale en WebSpeech handlers que viven por toda la sesión
  const onTranscriptRef = useRef(onTranscript);
  const onFinalTranscriptRef = useRef(onFinalTranscript);
  const onStopRef = useRef(onStop);
  const onCancelRef = useRef(onCancel);
  useEffect(() => { onTranscriptRef.current = onTranscript; }, [onTranscript]);
  useEffect(() => { onFinalTranscriptRef.current = onFinalTranscript; }, [onFinalTranscript]);
  useEffect(() => { onStopRef.current = onStop; }, [onStop]);
  useEffect(() => { onCancelRef.current = onCancel; }, [onCancel]);

  const [recorder] = useState<AudioCapture>(() => customRecorder || new AudioRecorder());
  const webSpeechRef = useRef<LiveTranscription | null>(null);
  const baseTextRef = useRef('');
  const liveTextRef = useRef('');
  const heldAudioRef = useRef<Promise<Blob | null> | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startTimeRef = useRef(0);
  const openingCaptureRef = useRef(false);
  const sessionGenerationRef = useRef(0);
  const stoppingGenerationRef = useRef<number | null>(null);
  const transcriptionControllerRef = useRef<AbortController | null>(null);

  // Verificación de soporte de hardware o speech
  useEffect(() => {
    const supported = Boolean(customRecorder) || AudioRecorder.isSupported() ||
      (useLiveRecognition && (transcriptionService.supportsLive?.() ?? Boolean(transcriptionService.getWebSpeech)));
    setIsSupported(supported);
  }, [customRecorder, transcriptionService, useLiveRecognition]);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const clearMaxDurationTimer = useCallback(() => {
    if (maxDurationTimerRef.current) {
      clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
  }, []);

  const releaseSession = useCallback(() => {
    sessionGenerationRef.current += 1;
    openingCaptureRef.current = false;
    transcriptionControllerRef.current?.abort();
    heldAudioRef.current = null;
    clearSilenceTimer();
    clearMaxDurationTimer();
    stopMeter();
    webSpeechRef.current?.abortListening();
    webSpeechRef.current = null;
    recorder.cancel();
  }, [clearSilenceTimer, clearMaxDurationTimer, stopMeter, recorder]);

  /**
   * Detiene la escucha y procesa la transcripción con la estrategia configurada.
   * @param {boolean} [autoSend=false] - Si es true, activa la bandera para enviar automáticamente.
   */
  const stopListening = useCallback(async (autoSend = false) => {
    const generation = sessionGenerationRef.current;
    const controller = transcriptionControllerRef.current;
    const isCurrent = () => generation === sessionGenerationRef.current && !controller?.signal.aborted;
    if (!controller || !isCurrent() || stoppingGenerationRef.current === generation) return;
    stoppingGenerationRef.current = generation;
    const duration = Date.now() - (startTimeRef.current || 0);

    // El permiso puede resolverse después de que el usuario haya detenido el dictado.
    if (openingCaptureRef.current) {
      releaseSession();
      setIsPreparing(false);
      setIsListening(false);
      if (duration >= 400) setErrorMessage('No pudimos detectar voz. Por favor intentá hablar de nuevo.');
      onStopRef.current?.();
      return;
    }

    clearSilenceTimer();
    clearMaxDurationTimer();
    stopMeter();
    setIsRecordingReady(false);
    setIsSpeaking(false);
    setHasLiveTranscription(false);

    // 1. Detener dictado en vivo
    if (webSpeechRef.current) {
      webSpeechRef.current.stopListening();
      webSpeechRef.current = null;
    }

    const liveText = liveTextRef.current.trim();
    const base = baseTextRef.current.trim();
    const emitTranscript = (text: string) => {
      const combined = base ? `${base} ${text}` : text;
      onTranscriptRef.current?.(combined, autoSend);
      onFinalTranscriptRef.current?.(combined);
      scrollToActiveEnd();
    };
    const finish = () => {
      liveTextRef.current = '';
      baseTextRef.current = '';
      setIsProcessing(false);
      onStopRef.current?.();
    };

    if (liveText && useLiveRecognition) {
      if (recorder.isRecording()) {
        recorder.stop().catch(() => {});
      } else {
        recorder.releaseHardware();
      }
      setIsListening(false);
      emitTranscript(liveText);
      finish();
      return;
    }

    setIsListening(false);
    setIsProcessing(true);
    let audioBlob: Blob | null = null;
    const heldAudio = heldAudioRef.current;
    heldAudioRef.current = null;
    if (heldAudio || recorder.isRecording()) {
      try {
        audioBlob = await (heldAudio ?? recorder.stop());
      } catch (err) {
        console.warn('[useVoiceInput] Error al detener grabador:', err);
      }
    } else {
      recorder.releaseHardware();
    }

    if (!isCurrent()) return;
    if (duration < 400 || !audioBlob || audioBlob.size < 800) {
      if (duration >= 400) setErrorMessage('No pudimos detectar voz. Por favor intentá hablar de nuevo.');
      finish();
      return;
    }

    try {
      const transcribedText = (await transcriptionService.transcribe(audioBlob, { signal: controller.signal,
        ...(transcriptionContext && { context: transcriptionContext }),
        ...(vocabulary && { vocabulary }),
      }))?.trim() ?? '';
      if (!isCurrent()) return;

      if (!isEmptyTranscript(transcribedText)) emitTranscript(transcribedText);
      else setErrorMessage('No pudimos detectar voz. Por favor intentá hablar de nuevo.');
    } catch (transcribeErr) {
      if (!isCurrent()) return;
      console.warn('[useVoiceInput] Transcripción no completada:', readAudioError(transcribeErr).message);
      setErrorMessage(transcriptionContext === 'admin' ? (readAudioError(transcribeErr).message || 'No pudimos transcribir el audio.')
        : 'No pudimos procesar el audio. Por favor intentá de nuevo.');
    } finally {
      if (isCurrent()) finish();
    }
  }, [transcriptionService, transcriptionContext, vocabulary, clearSilenceTimer, clearMaxDurationTimer,
    stopMeter, scrollToActiveEnd, releaseSession, recorder, useLiveRecognition]);

  /**
   * Cancela inmediatamente la escucha/grabación descartando el audio
   * sin procesarlo por IA ni enviar ningún mensaje.
   */
  const cancelListening = useCallback(() => {
    releaseSession();
    setIsSpeaking(false);
    setHasLiveTranscription(false);
    liveTextRef.current = '';
    setIsRecordingReady(false);
    setIsListening(false);
    setIsPreparing(false);
    setIsProcessing(false);
    setErrorMessage('');
    const originalBase = baseTextRef.current;
    baseTextRef.current = '';
    onCancelRef.current?.(originalBase);
    onStopRef.current?.();
  }, [releaseSession]);

  /**
   * Inicia el proceso de escucha del micrófono.
   * @param {string} [currentInputText='']
   */
  const startListening = useCallback(async (currentInputText = '') => {
    if (isListening && useLiveRecognition) {
      stopListening(false);
      return;
    }
    if (isListening || isRecordingReady || isProcessing || openingCaptureRef.current) return;

    if (!isSupported) {
      const isHttpsIssue = typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
      setErrorMessage(
        isHttpsIssue
          ? 'El micrófono requiere HTTPS en la red local.'
          : 'Tu navegador no soporta captura de micrófono.'
      );
      return;
    }

    const generation = ++sessionGenerationRef.current;
    transcriptionControllerRef.current?.abort();
    const controller = new AbortController();
    transcriptionControllerRef.current = controller;
    const isCurrent = () => generation === sessionGenerationRef.current && !controller.signal.aborted;
    setErrorMessage('');
    liveTextRef.current = '';
    startTimeRef.current = Date.now();
    baseTextRef.current = currentInputText ? currentInputText.trim() : '';

    setHasLiveTranscription(false);
    setIsPreparing(true);
    setIsListening(true);

    // 1. Iniciar hardware de grabación de forma sincrónica con el gesto del usuario (User Activation)
    let recorderError: unknown = null;
    let track: MediaStreamTrack | undefined;
    openingCaptureRef.current = true;
    try {
      const stream = await recorder.start();
      if (!isCurrent()) return;
      startMeter(stream);
      track = stream?.getAudioTracks?.()?.[0];
    } catch (err) {
      if (!isCurrent()) return;
      recorderError = err;
      console.warn('[useVoiceInput] Grabador de audio no iniciado:', readAudioError(err).message);
    }

    openingCaptureRef.current = false;
    setIsPreparing(false);

    // El dictado en vivo se usa en búsqueda y chat.
    let webSpeechActive = false;
    if (useLiveRecognition && transcriptionService.getWebSpeech) {
      try {
        if (webSpeechRef.current) {
          webSpeechRef.current.abortListening();
          webSpeechRef.current = null;
        }

        const speechStrategy = transcriptionService.getWebSpeech();
        if (speechStrategy) {
          webSpeechRef.current = speechStrategy;

          const recognition = speechStrategy.startListening({
            onSpeechStart: () => { if (isCurrent()) setIsSpeaking(true); },
            onSpeechEnd: () => { if (isCurrent()) setIsSpeaking(false); },
            onTranscript: (speechPart) => {
              if (!isCurrent()) return;
              const cleanPart = (speechPart || '').trim();
              if (isEmptyTranscript(cleanPart)) return;
              liveTextRef.current = cleanPart;
              setHasLiveTranscription(true);
              const base = baseTextRef.current;
              const combined = base ? `${base} ${cleanPart}` : cleanPart;
              onTranscriptRef.current?.(combined, false);
              scrollToActiveEnd();

              // Timeout de seguridad generoso (60s) para no cortar al usuario mientras habla o piensa
              clearSilenceTimer();
              silenceTimerRef.current = setTimeout(() => {
                if (isCurrent()) stopListening(false);
              }, 60000);
            },
            onError: (speechError) => {
              if (!isCurrent()) return;
              const errType = typeof speechError === 'object' && speechError !== null && 'error' in speechError ? speechError.error : undefined;
              console.warn('[useVoiceInput] Web Speech info:', errType || speechError);
              // Si el servicio de dictado del navegador no está disponible, la
              // grabación sigue intacta: al detener, la IA transcribe el audio.
              // Nunca cancelar el micrófono por un error de Web Speech.
              if (errType === 'not-allowed' || errType === 'service-not-allowed' || errType === 'network' || errType === 'audio-capture') {
                webSpeechRef.current?.abortListening();
                webSpeechRef.current = null;
                setHasLiveTranscription(false);
                setIsSpeaking(false);
                if (recorderError && !recorder.isRecording()) {
                  releaseSession();
                  setIsListening(false);
                  setErrorMessage(readAudioError(recorderError).message || 'No pudimos iniciar el micrófono.');
                }
              }
            },
          }, track);
          webSpeechActive = recognition !== null;
        }
      } catch (speechErr) {
        console.warn('[useVoiceInput] WebSpeech no disponible:', speechErr);
      }
    }

    // Si ni el hardware ni WebSpeech pudieron iniciar, reportar error y abortar
    if (recorderError && !webSpeechActive) {
      const { name: errName, message } = readAudioError(recorderError);
      const errMsg = message.toLowerCase();
      const isPermissionDenied =
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errMsg.includes('denied') ||
        errMsg.includes('bloqueado') ||
        errMsg.includes('permiso');

      if (isPermissionDenied) {
        setErrorMessage('El micrófono está bloqueado en tu navegador.');
      } else if (errMsg.includes('https') || errMsg.includes('segura')) {
        setErrorMessage('El micrófono requiere conexión segura (HTTPS).');
      } else {
        setErrorMessage(message || 'Error al iniciar el micrófono.');
      }
      setIsListening(false);
      releaseSession();
      return;
    }

    clearMaxDurationTimer();
    maxDurationTimerRef.current = setTimeout(() => {
      if (!isCurrent()) return;
      if (useLiveRecognition) {
        void stopListening();
        return;
      }
      stopMeter();
      heldAudioRef.current = recorder.stop().catch(error => {
        console.warn('[useVoiceInput] Error al conservar grabación:', readAudioError(error).message);
        return null;
      });
      setIsListening(false);
      setIsRecordingReady(true);
    }, MAX_RECORDING_MS);
  }, [isListening, isRecordingReady, isProcessing, isSupported, scrollToActiveEnd, stopListening, transcriptionService,
    startMeter, stopMeter, clearSilenceTimer, clearMaxDurationTimer, recorder, releaseSession, useLiveRecognition]);

  // El mismo finalizador cancela permisos, hardware y peticiones al desmontar.
  useEffect(() => () => releaseSession(), [releaseSession]);

  return {
    audioLevel,
    isSpeaking: isSpeaking || audioLevel > 0.045,
    hasLiveTranscription,
    isListening,
    isPreparing,
    isRecordingReady,
    isProcessing,
    isSupported,
    errorMessage,
    setErrorMessage,
    startListening,
    stopListening,
    cancelListening,
    scrollRef: targetScrollRef,
    scrollToActiveEnd,
  };
}
