import type { RefObject } from 'react';
import type { AudioCapture } from '../services/audio/audioRecorder.js';
import type { LiveTranscription, TranscriptionService } from '../services/audio/transcriptionService.js';
import { readAudioError } from '../services/audio/audioError.js';
import { useVoiceMeter } from './useVoiceMeter.js';
import { useState, useRef, useEffect, useCallback } from 'react';
import { AudioRecorder } from '../services/audio/audioRecorder.js';
import { defaultTranscriptionService } from '../services/audio/transcriptionService.js';
import { startDictationPreview } from '../services/audio/dictationPreview.js';
import { isEmptyTranscript } from '../../shared/mediaTransport.js';

function shrinksTranscript(current: string, candidate: string) {
  return current.trim().split(/\s+/).length > candidate.trim().split(/\s+/).length + 2;
}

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
  transcriptionContext,
  vocabulary,
}: {
  onTranscript?: (text: string, autoSend?: boolean, alternate?: string) => void;
  onFinalTranscript?: (text: string) => void;
  onStop?: () => void;
  onCancel?: (originalText: string) => void;
  recorder?: AudioCapture;
  transcriptionService?: TranscriptionService;
  scrollRef?: RefObject<HTMLElement | null>;
  monitorAudio?: boolean;
  transcriptionContext?: 'admin';
  vocabulary?: string;
} = {}) {
  const { audioLevel, startMeter, stopMeter } = useVoiceMeter(monitorAudio);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [hasLiveTranscription, setHasLiveTranscription] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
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

  const [recorder] = useState<AudioCapture>(() => customRecorder || new AudioRecorder(transcriptionContext === 'admin'));
  const webSpeechRef = useRef<LiveTranscription | null>(null);
  const baseTextRef = useRef('');
  const liveTextRef = useRef('');
  const previewTextRef = useRef('');
  const remotePreviewRef = useRef<ReturnType<typeof startDictationPreview> | null>(null);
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
      (transcriptionService.supportsLive?.() ?? Boolean(transcriptionService.getWebSpeech));
    setIsSupported(supported);
  }, [customRecorder, transcriptionService]);

  const stopPreview = useCallback(() => {
    remotePreviewRef.current?.stop();
    remotePreviewRef.current = null;
  }, []);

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
    clearSilenceTimer();
    clearMaxDurationTimer();
    stopPreview();
    stopMeter();
    webSpeechRef.current?.abortListening();
    webSpeechRef.current = null;
    recorder.cancel();
  }, [clearSilenceTimer, clearMaxDurationTimer, stopMeter, stopPreview, recorder]);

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
    stopPreview();
    stopMeter();
    setIsSpeaking(false);
    setHasLiveTranscription(false);

    // 1. Detener dictado en vivo
    if (webSpeechRef.current) {
      webSpeechRef.current.stopListening();
      webSpeechRef.current = null;
    }

    const liveText = liveTextRef.current.trim();
    const base = baseTextRef.current.trim();
    const preview = previewTextRef.current.trim() || liveText;
    const isAdmin = transcriptionContext === 'admin';
    const emitTranscript = (text: string, confirmed: boolean) => {
      const combined = base ? `${base} ${text}` : text;
      const alternate = isAdmin && confirmed && preview && preview !== text ? preview : undefined;
      if (alternate) onTranscriptRef.current?.(combined, autoSend && confirmed, alternate);
      else onTranscriptRef.current?.(combined, autoSend && confirmed);
      if (confirmed) onFinalTranscriptRef.current?.(combined);
      scrollToActiveEnd();
    };
    const finish = () => {
      liveTextRef.current = '';
      previewTextRef.current = '';
      baseTextRef.current = '';
      setIsProcessing(false);
      onStopRef.current?.();
    };

    if (liveText && !isAdmin) {
      if (recorder.isRecording()) {
        recorder.stop().catch(() => {});
      } else {
        recorder.releaseHardware();
      }
      setIsListening(false);
      emitTranscript(liveText, true);
      finish();
      return;
    }

    setIsListening(false);
    setIsProcessing(true);
    let audioBlob: Blob | null = null;
    if (recorder.isRecording()) {
      try {
        audioBlob = await recorder.stop();
      } catch (err) {
        console.warn('[useVoiceInput] Error al detener grabador:', err);
      }
    } else {
      recorder.releaseHardware();
    }

    if (!isCurrent()) return;
    if (duration < 400 || !audioBlob || audioBlob.size < 800) {
      if (preview) emitTranscript(preview, false);
      else if (duration >= 400) setErrorMessage('No pudimos detectar voz. Por favor intentá hablar de nuevo.');
      finish();
      return;
    }

    try {
      const transcribedText = (await transcriptionService.transcribe(audioBlob, { signal: controller.signal,
        ...(transcriptionContext && { context: transcriptionContext }),
        ...(vocabulary && { vocabulary }),
      }))?.trim() ?? '';
      if (!isCurrent()) return;

      if (!isEmptyTranscript(transcribedText)) emitTranscript(transcribedText, true);
      else if (preview) {
        emitTranscript(preview, false);
        setErrorMessage('Revisá el texto parcial. El audio final no se pudo confirmar.');
      }
      else setErrorMessage('No pudimos detectar voz. Por favor intentá hablar de nuevo.');
    } catch (transcribeErr) {
      if (!isCurrent()) return;
      console.warn('[useVoiceInput] Transcripción no completada:', readAudioError(transcribeErr).message);
      if (preview) {
        emitTranscript(preview, false);
        setErrorMessage('No se pudo completar el dictado. Revisá el texto antes de usarlo.');
      } else {
        setErrorMessage(isAdmin ? (readAudioError(transcribeErr).message || 'No pudimos transcribir el audio.')
          : 'No pudimos procesar el audio. Por favor intentá de nuevo.');
      }
    } finally {
      if (isCurrent()) finish();
    }
  }, [transcriptionService, transcriptionContext, vocabulary, clearSilenceTimer, clearMaxDurationTimer, stopMeter, scrollToActiveEnd, releaseSession, stopPreview, recorder]);

  /**
   * Cancela inmediatamente la escucha/grabación descartando el audio
   * sin procesarlo por IA ni enviar ningún mensaje.
   */
  const cancelListening = useCallback(() => {
    releaseSession();
    setIsSpeaking(false);
    setHasLiveTranscription(false);
    liveTextRef.current = '';
    previewTextRef.current = '';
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
    if (isListening) {
      stopListening(false);
      return;
    }
    if (isProcessing || openingCaptureRef.current) return;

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
    previewTextRef.current = '';
    startTimeRef.current = Date.now();
    baseTextRef.current = currentInputText ? currentInputText.trim() : '';

    setHasLiveTranscription(false);
    setIsPreparing(true);
    setIsListening(true);

    // Tope de seguridad: un dictado abierto para siempre genera audios
    // gigantes (413 en el servidor) y deja el micrófono encendido.
    clearMaxDurationTimer();
    maxDurationTimerRef.current = setTimeout(() => {
      if (isCurrent()) stopListening(false);
    }, 120000);


    // 1. Iniciar hardware de grabación de forma sincrónica con el gesto del usuario (User Activation)
    let recorderError: unknown = null;
    let track: MediaStreamTrack | undefined;
    openingCaptureRef.current = true;
    try {
      const stream = await recorder.start();
      if (!isCurrent()) return;
      startMeter(stream);
      track = stream?.getAudioTracks?.()?.[0];
      if (transcriptionContext === 'admin' && recorder.readPreview) {
        remotePreviewRef.current = startDictationPreview({
          service: transcriptionService,
          readAudio: () => recorder.readPreview?.() ?? null,
          vocabulary,
          onText: text => {
            if (!isCurrent() || shrinksTranscript(previewTextRef.current, text)) return;
            previewTextRef.current = text;
            setHasLiveTranscription(true);
            const base = baseTextRef.current;
            onTranscriptRef.current?.(base ? `${base} ${text}` : text, false);
            scrollToActiveEnd();
          },
        });
      }
    } catch (err) {
      if (!isCurrent()) return;
      recorderError = err;
      console.warn('[useVoiceInput] Grabador de audio no iniciado:', readAudioError(err).message);
    }

    openingCaptureRef.current = false;
    setIsPreparing(false);

    // 2. Iniciar WebSpeech concurrentemente si está soportado para previsualización o reconocimiento
    let webSpeechActive = false;
    if (transcriptionService.getWebSpeech) {
      try {
        if (webSpeechRef.current) {
          webSpeechRef.current.abortListening();
          webSpeechRef.current = null;
        }

        const speechStrategy = transcriptionService.getWebSpeech(transcriptionContext === 'admin' ? { preserveWords: true } : undefined);
        if (speechStrategy) {
          webSpeechRef.current = speechStrategy;

          const recognition = speechStrategy.startListening({
            onSpeechStart: () => { if (isCurrent()) setIsSpeaking(true); },
            onSpeechEnd: () => { if (isCurrent()) setIsSpeaking(false); },
            onTranscript: (speechPart) => {
              if (!isCurrent()) return;
              const cleanPart = (speechPart || '').trim();
              if (isEmptyTranscript(cleanPart)) return;
              const changed = cleanPart !== liveTextRef.current;

              liveTextRef.current = cleanPart;
              if (changed) remotePreviewRef.current?.noteNativeText();
              if (transcriptionContext === 'admin' && shrinksTranscript(previewTextRef.current, cleanPart)) return;
              previewTextRef.current = cleanPart;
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
        console.warn('[useVoiceInput] WebSpeech no disponible para previsualización:', speechErr);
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
  }, [isListening, isProcessing, isSupported, scrollToActiveEnd, stopListening, transcriptionService, transcriptionContext, vocabulary,
    startMeter, clearSilenceTimer, clearMaxDurationTimer, recorder, releaseSession]);

  // El mismo finalizador cancela permisos, hardware y peticiones al desmontar.
  useEffect(() => () => releaseSession(), [releaseSession]);

  return {
    audioLevel,
    isSpeaking: isSpeaking || audioLevel > 0.045,
    hasLiveTranscription,
    isListening,
    isPreparing,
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
