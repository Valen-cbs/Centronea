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
 * @param {AudioRecorder} [options.recorder] - Instancia personalizada del grabador (DIP).
 * @param {any} [options.transcriptionService] - Estrategia de transcripción personalizada (OCP / DIP).
 */
export function useVoiceInput({
  onTranscript,
  onStop,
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

    // 1. Detener dictado en vivo
    if (webSpeechRef.current) {
      webSpeechRef.current.stopListening();
      webSpeechRef.current = null;
    }

    // 2. Detener grabador de audio y obtener el Blob
    const recorder = recorderRef.current;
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

    const willAutoSend = shouldAutoSendRef.current;
    const liveText = liveTextRef.current.trim();

    // Si el reconocimiento en vivo ya capturó el texto con éxito, retornamos directamente
    if (liveText) {
      const base = baseTextRef.current;
      const combined = base ? `${base} ${liveText}` : liveText;
      onTranscript?.(combined, willAutoSend);
      onStop?.();
      return;
    }

    // Si hay audio grabado con tamaño suficiente, delegamos al servicio de IA (OCP)
    if (audioBlob && audioBlob.size > 800) {
      setIsProcessing(true);
      try {
        const transcribedText = await transcriptionService.transcribe(audioBlob);
        if (transcribedText) {
          const base = baseTextRef.current;
          const combined = base ? `${base} ${transcribedText}` : transcribedText;
          onTranscript?.(combined, willAutoSend);
        }
      } catch (transcribeErr) {
        console.error('[useVoiceInput] Error en servicio de transcripción:', transcribeErr);
        setErrorMessage('No se pudo procesar el audio con la IA.');
      } finally {
        setIsProcessing(false);
        onStop?.();
      }
    } else {
      onStop?.();
    }
  }, [onTranscript, onStop, transcriptionService]);

  /**
   * Inicia el proceso de escucha del micrófono.
   * @param {string} [currentInputText='']
   */
  const startListening = useCallback(async (currentInputText = '') => {
    if (isListening) {
      stopListening(false);
      return;
    }

    setErrorMessage('');
    liveTextRef.current = '';
    shouldAutoSendRef.current = false;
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
      const speechStrategy = transcriptionService.getWebSpeech();
      webSpeechRef.current = speechStrategy;

      speechStrategy.startListening({
        onTranscript: (speechPart) => {
          liveTextRef.current = speechPart;
          const base = baseTextRef.current;
          const combined = base ? `${base} ${speechPart}` : speechPart;
          onTranscript?.(combined, false);

          // Pausar automáticamente tras 4 segundos de inactividad
          clearSilenceTimer();
          silenceTimerRef.current = setTimeout(() => {
            stopListening(false);
          }, 4000);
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
  };
}
