import { useState, useRef, useEffect, useCallback } from 'react';
import { AudioRecorder } from '../services/audio/audioRecorder.js';
import { defaultTranscriptionService, WebSpeechTranscriptionStrategy } from '../services/audio/transcriptionService.js';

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
 * @param {any} [options.transcriptionService] - Estrategia de transcripción personalizada (OCP / DIP).
 * @param {import('react').RefObject<any>} [options.scrollRef] - Referencia al input, textarea o ticker container a auto-deslizar horizontalmente mientras se habla.
 */
export function useVoiceInput({
  onTranscript,
  onStop,
  onCancel,
  recorder: customRecorder,
  transcriptionService = defaultTranscriptionService,
  scrollRef: externalScrollRef,
  monitorAudio = false,
} = {}) {
  const [audioLevel, setAudioLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [hasLiveTranscription, setHasLiveTranscription] = useState(false);
  const meterRef = useRef(null);
  const stopMeter = useCallback(() => {
    const meter = meterRef.current;
    meterRef.current = null;
    if (meter) { cancelAnimationFrame(meter.frame); meter.source.disconnect(); meter.context.close().catch(() => {}); }
  }, []);

  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  // Auto-scroll horizontal centralizado: mantiene siempre a la vista lo que se va diciendo
  const internalScrollRef = useRef(null);
  const targetScrollRef = externalScrollRef || internalScrollRef;

  const scrollToActiveEnd = useCallback(() => {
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
  const onStopRef = useRef(onStop);
  const onCancelRef = useRef(onCancel);
  useEffect(() => { onTranscriptRef.current = onTranscript; }, [onTranscript]);
  useEffect(() => { onStopRef.current = onStop; }, [onStop]);
  useEffect(() => { onCancelRef.current = onCancel; }, [onCancel]);

  const recorderRef = useRef(customRecorder || new AudioRecorder());
  const webSpeechRef = useRef(null);
  const baseTextRef = useRef('');
  const liveTextRef = useRef('');
  const shouldAutoSendRef = useRef(false);
  const silenceTimerRef = useRef(null);
  const startTimeRef = useRef(0);
  const isCancelledRef = useRef(false);

  // Verificación de soporte de hardware o speech
  useEffect(() => {
    const supported = AudioRecorder.isSupported() || WebSpeechTranscriptionStrategy.isSupported();
    setIsSupported(supported);
  }, []);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  /**
   * Detiene la escucha y procesa la transcripción con la estrategia configurada.
   * @param {boolean} [autoSend=false] - Si es true, activa la bandera para enviar automáticamente.
   */
  const stopListening = useCallback(async (autoSend = false) => {
    clearSilenceTimer();
    stopMeter();
    setAudioLevel(0);
    setIsSpeaking(false);
    setHasLiveTranscription(false);
    shouldAutoSendRef.current = autoSend;
    const duration = Date.now() - (startTimeRef.current || 0);

    // 1. Detener dictado en vivo
    if (webSpeechRef.current) {
      webSpeechRef.current.stopListening();
      webSpeechRef.current = null;
    }

    const willAutoSend = shouldAutoSendRef.current;
    const liveText = liveTextRef.current.trim();
    const base = baseTextRef.current.trim();
    const recorder = recorderRef.current;

    // 2. Si el reconocimiento en vivo capturó texto, usamos de inmediato ese texto
    if (liveText) {
      if (recorder.isRecording()) {
        recorder.stop().catch(() => {});
      } else {
        recorder.releaseHardware();
      }
      setIsListening(false);
      const combined = base ? `${base} ${liveText}` : liveText;
      liveTextRef.current = '';
      baseTextRef.current = '';
      onTranscriptRef.current?.(combined, willAutoSend);
      scrollToActiveEnd();
      onStopRef.current?.();
      return;
    }

    // 3. Si no hubo texto en vivo (ej. WebSpeech no emitió o falló), detener grabador para obtener Blob de audio y procesar con IA
    let audioBlob = null;
    if (recorder.isRecording()) {
      try {
        audioBlob = await recorder.stop();
      } catch (err) {
        console.warn('[useVoiceInput] Error al detener grabador:', err);
      }
    } else {
      recorder.releaseHardware();
    }

    setIsListening(false);

    // 4. Detección de click accidental o silencio sin voz
    if (duration < 400 || !audioBlob || audioBlob.size < 800) {
      liveTextRef.current = '';
      baseTextRef.current = '';
      setIsProcessing(false);
      if (duration >= 400) {
        setErrorMessage('No pudimos detectar voz. Por favor intentá hablar de nuevo.');
      }
      onStopRef.current?.();
      return;
    }

    // 5. Si hay audio grabado con tamaño y duración válidos, transcribimos con IA
    if (isCancelledRef.current) return;
    setIsProcessing(true);
    try {
      const transcribedText = (await transcriptionService.transcribe(audioBlob))?.trim();
      if (isCancelledRef.current) return;

      const isSilence = !transcribedText || 
        transcribedText.toUpperCase().includes('SILENCE') || 
        transcribedText.toUpperCase() === 'NO_SPEECH' ||
        transcribedText === '.';

      if (!isSilence) {
        const combined = base ? `${base} ${transcribedText}` : transcribedText;
        onTranscriptRef.current?.(combined, willAutoSend);
        scrollToActiveEnd();
      } else {
        setErrorMessage('No pudimos detectar voz. Por favor intentá hablar de nuevo.');
      }
    } catch (transcribeErr) {
      if (isCancelledRef.current) return;
      console.warn('[useVoiceInput] Transcripción no completada:', transcribeErr?.message);
      setErrorMessage('No pudimos procesar el audio. Por favor intentá de nuevo.');
    } finally {
      if (!isCancelledRef.current) {
        liveTextRef.current = '';
        baseTextRef.current = '';
        setIsProcessing(false);
        onStopRef.current?.();
      }
    }
  }, [transcriptionService, clearSilenceTimer, stopMeter, scrollToActiveEnd]);

  /**
   * Cancela inmediatamente la escucha/grabación descartando el audio
   * sin procesarlo por IA ni enviar ningún mensaje.
   */
  const cancelListening = useCallback(() => {
    isCancelledRef.current = true;
    stopMeter();
    setAudioLevel(0);
    setIsSpeaking(false);
    setHasLiveTranscription(false);
    clearSilenceTimer();
    shouldAutoSendRef.current = false;
    liveTextRef.current = '';

    // 1. Abortar dictado en vivo
    if (webSpeechRef.current) {
      webSpeechRef.current.abortListening();
      webSpeechRef.current = null;
    }

    // 2. Cancelar el grabador de audio liberando el micrófono
    const recorder = recorderRef.current;
    if (recorder) {
      recorder.cancel();
    }

    setIsListening(false);
    setIsProcessing(false);
    setErrorMessage('');

    const originalBase = baseTextRef.current;
    baseTextRef.current = '';

    onCancelRef.current?.(originalBase);
    onStopRef.current?.();
  }, [clearSilenceTimer, stopMeter]);

  /**
   * Inicia el proceso de escucha del micrófono.
   * @param {string} [currentInputText='']
   */
  const startListening = useCallback(async (currentInputText = '') => {
    if (isListening) {
      stopListening(false);
      return;
    }

    if (!isSupported) {
      const isHttpsIssue = typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
      setErrorMessage(
        isHttpsIssue
          ? 'El micrófono requiere HTTPS en la red local.'
          : 'Tu navegador no soporta captura de micrófono.'
      );
      return;
    }

    isCancelledRef.current = false;
    setErrorMessage('');
    liveTextRef.current = '';
    shouldAutoSendRef.current = false;
    startTimeRef.current = Date.now();
    baseTextRef.current = currentInputText ? currentInputText.trim() : '';

    setIsListening(true);


    // 1. Iniciar hardware de grabación de forma sincrónica con el gesto del usuario (User Activation)
    const recorder = recorderRef.current;
    let recorderError = null;
    try {
      const stream = await recorder.start();
      if (isCancelledRef.current) { recorder.cancel(); return; }
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (monitorAudio && AudioContext && stream?.getAudioTracks) {
        try {
          const context = new AudioContext();
          const analyser = context.createAnalyser();
          analyser.fftSize = 256;
          const source = context.createMediaStreamSource(stream);
          source.connect(analyser);
          const samples = new Uint8Array(analyser.fftSize);
          const meter = { context, source, frame: 0, last: 0 };
          meterRef.current = meter;
          context.resume().catch(() => {});
          const sample = time => {
            if (meterRef.current !== meter) return;
            if (time - meter.last >= 80) {
              analyser.getByteTimeDomainData(samples);
              let energy = 0;
              for (const value of samples) energy += ((value - 128) / 128) ** 2;
              setAudioLevel(Math.min(1, Math.sqrt(energy / samples.length) * 6));
              meter.last = time;
            }
            meter.frame = requestAnimationFrame(sample);
          };
          meter.frame = requestAnimationFrame(sample);
        } catch { /* El dictado sigue disponible si el medidor no está soportado. */ }
      }
    } catch (err) {
      recorderError = err;
      console.warn('[useVoiceInput] Grabador de audio no iniciado:', err?.message);
    }

    // 2. Iniciar WebSpeech concurrentemente si está soportado para previsualización o reconocimiento
    let webSpeechActive = false;
    if (transcriptionService.getWebSpeech && WebSpeechTranscriptionStrategy.isSupported()) {
      try {
        if (webSpeechRef.current) {
          webSpeechRef.current.abortListening();
          webSpeechRef.current = null;
        }

        const speechStrategy = transcriptionService.getWebSpeech?.();
        if (speechStrategy) {
          webSpeechRef.current = speechStrategy;

          speechStrategy.startListening({
            onSpeechStart: () => { if (!isCancelledRef.current) setIsSpeaking(true); },
            onSpeechEnd: () => setIsSpeaking(false),
            onTranscript: (speechPart) => {
              if (isCancelledRef.current) return;
              const cleanPart = (speechPart || '').trim();
              if (!cleanPart) return;

              liveTextRef.current = cleanPart;
              const base = baseTextRef.current;
              const combined = base ? `${base} ${cleanPart}` : cleanPart;
              onTranscriptRef.current?.(combined, false);
              scrollToActiveEnd();

              // Timeout de seguridad generoso (60s) para no cortar al usuario mientras habla o piensa
              clearSilenceTimer();
              silenceTimerRef.current = setTimeout(() => {
                stopListening(false);
              }, 60000);
            },
            onError: (speechError) => {
              console.warn('[useVoiceInput] Web Speech info:', speechError?.error || speechError);
              const errType = speechError?.error;
              if (errType === 'not-allowed') {
                setErrorMessage('El micrófono está bloqueado en tu navegador.');
                stopMeter();
                recorder.cancel();
                webSpeechRef.current?.abortListening();
                webSpeechRef.current = null;
                setIsListening(false);
                setIsSpeaking(false);
              }
            },
          });
          webSpeechActive = true;
          setHasLiveTranscription(true);
        }
      } catch (speechErr) {
        console.warn('[useVoiceInput] WebSpeech no disponible para previsualización:', speechErr);
      }
    }

    // Si ni el hardware ni WebSpeech pudieron iniciar, reportar error y abortar
    if (recorderError && !webSpeechActive) {
      const errName = recorderError?.name || '';
      const errMsg = (recorderError?.message || '').toLowerCase();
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
        setErrorMessage(recorderError?.message || 'Error al iniciar el micrófono.');
      }
      setIsListening(false);
      return;
    }
  }, [isListening, isSupported, scrollToActiveEnd, stopListening, transcriptionService, monitorAudio, stopMeter]);

  // Limpieza al desmontar el componente (evita que el micrófono quede abierto)
  useEffect(() => {
    return () => {
      isCancelledRef.current = true;
      clearSilenceTimer();
      stopMeter();
      const recorder = recorderRef.current;
      const webSpeech = webSpeechRef.current;
      if (recorder) {
        recorder.cancel();
      }
      if (webSpeech) {
        webSpeech.abortListening();
      }
    };
  }, [clearSilenceTimer, stopMeter]);

  return {
    audioLevel,
    isSpeaking: isSpeaking || audioLevel > 0.045,
    hasLiveTranscription,
    isListening,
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
