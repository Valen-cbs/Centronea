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
 * @param {(text: string, autoSend?: boolean) => void} [options.onTranscript] - Callback al recibir texto transcripto.
 * @param {() => void} [options.onStop] - Callback al finalizar el ciclo de escucha.
 * @param {(originalText: string) => void} [options.onCancel] - Callback al cancelar voluntariamente la escucha sin procesar.
 * @param {AudioRecorder} [options.recorder] - Instancia personalizada del grabador (DIP).
 * @param {any} [options.transcriptionService] - Estrategia de transcripción personalizada (OCP / DIP).
 */
export function useVoiceInput({
  onTranscript,
  onStop,
  onCancel,
  recorder: customRecorder,
  transcriptionService = defaultTranscriptionService,
} = {}) {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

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

  const clearSilenceTimer = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  /**
   * Detiene la escucha y procesa la transcripción con la estrategia configurada.
   * @param {boolean} [autoSend=false] - Si es true, activa la bandera para enviar automáticamente.
   */
  const stopListening = useCallback(async (autoSend = false) => {
    clearSilenceTimer();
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

    // 2. Si el reconocimiento en vivo ya capturó el texto con éxito, retornamos directamente sin esperar empaquetado de Blob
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
      onTranscript?.(combined, willAutoSend);
      onStop?.();
      return;
    }

    // 3. Si no hubo texto en vivo, detener grabador para obtener Blob de audio y procesar con Gemini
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
    // Si la grabación duró menos de 750ms o el archivo es insignificante (< 1800 bytes de cabecera),
    // reconocemos que no se dijo nada y volvemos al estado inicial sin consultar IA ni dejar bloqueado el chat
    if (duration < 750 || !audioBlob || audioBlob.size < 1800) {
      liveTextRef.current = '';
      baseTextRef.current = '';
      setIsProcessing(false);
      onStop?.();
      return;
    }

    // 5. Si hay audio grabado con tamaño y duración válidos, transcribimos con IA (Gemini Flash)
    if (isCancelledRef.current) return;
    setIsProcessing(true);
    try {
      const transcribedText = (await transcriptionService.transcribe(audioBlob))?.trim();
      if (isCancelledRef.current) return;

      const isSilence = !transcribedText || 
        transcribedText.toUpperCase() === 'SILENCE' || 
        transcribedText.toUpperCase() === 'NO_SPEECH';

      if (!isSilence) {
        const combined = base ? `${base} ${transcribedText}` : transcribedText;
        onTranscript?.(combined, willAutoSend);
      }
    } catch (transcribeErr) {
      if (isCancelledRef.current) return;
      console.warn('[useVoiceInput] Transcripción no completada:', transcribeErr?.message);
      if (duration > 2500) {
        setErrorMessage('No pudimos entender el audio. Por favor intentá de nuevo.');
      }
    } finally {
      if (!isCancelledRef.current) {
        liveTextRef.current = '';
        baseTextRef.current = '';
        setIsProcessing(false);
        onStop?.();
      }
    }
  }, [onTranscript, onStop, transcriptionService]);

  /**
   * Cancela inmediatamente la escucha/grabación descartando el audio
   * sin procesarlo por IA ni enviar ningún mensaje.
   */
  const cancelListening = useCallback(() => {
    isCancelledRef.current = true;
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

    onCancel?.(originalBase);
    onStop?.();
  }, [onCancel, onStop]);

  /**
   * Inicia el proceso de escucha del micrófono.
   * @param {string} [currentInputText='']
   */
  const startListening = useCallback(async (currentInputText = '') => {
    if (isListening) {
      stopListening(false);
      return;
    }

    isCancelledRef.current = false;
    setErrorMessage('');
    liveTextRef.current = '';
    shouldAutoSendRef.current = false;
    startTimeRef.current = Date.now();
    baseTextRef.current = currentInputText ? currentInputText.trim() : '';

    const recorder = recorderRef.current;

    // 1. Iniciar hardware de grabación
    try {
      await recorder.start();
    } catch (err) {
      setErrorMessage(err.message || 'Error al iniciar el micrófono.');
      setIsListening(false);
      return;
    }

    setIsListening(true);

    // 2. Iniciar dictado en vivo en navegadores compatibles (Web Speech)
    if (transcriptionService.getWebSpeech) {
      if (webSpeechRef.current) {
        webSpeechRef.current.abortListening();
        webSpeechRef.current = null;
      }

      const speechStrategy = transcriptionService.getWebSpeech();
      webSpeechRef.current = speechStrategy;

      speechStrategy.startListening({
        onTranscript: (speechPart, meta = {}) => {
          if (isCancelledRef.current) return;
          const cleanPart = (speechPart || '').trim();
          if (!cleanPart) return;

          liveTextRef.current = cleanPart;
          const base = baseTextRef.current;
          const combined = base ? `${base} ${cleanPart}` : cleanPart;
          onTranscript?.(combined, false);

          // Pausar automáticamente con timeout adaptativo
          clearSilenceTimer();
          const delay = meta.isFinal ? 2200 : 3800;
          silenceTimerRef.current = setTimeout(() => {
            stopListening(false);
          }, delay);
        },
        onError: (speechError) => {
          console.log('[useVoiceInput] Web Speech info:', speechError);
        },
      });
    }
  }, [isListening, onTranscript, stopListening, transcriptionService]);

  // Limpieza al desmontar el componente (evita que el micrófono quede abierto)
  useEffect(() => {
    return () => {
      clearSilenceTimer();
      if (recorderRef.current) {
        recorderRef.current.cancel();
      }
      if (webSpeechRef.current) {
        webSpeechRef.current.abortListening();
      }
    };
  }, []);

  return {
    isListening,
    isProcessing,
    isSupported,
    errorMessage,
    setErrorMessage,
    startListening,
    stopListening,
    cancelListening,
  };
}
