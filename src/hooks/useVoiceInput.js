import { useState, useRef, useEffect, useCallback } from 'react';

/**
 * Hook especializado para reconocimiento de voz en tiempo real en el navegador (Web Speech API).
 * Proporciona transcripción en vivo, control de estados y manejo robusto de permisos.
 */
export function useVoiceInput({ onTranscript, onStop }) {
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  
  const recognitionRef = useRef(null);
  const baseTextRef = useRef('');
  const silenceTimerRef = useRef(null);

  useEffect(() => {
    const SpeechRecognition =
      typeof window !== 'undefined'
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    setIsSupported(Boolean(SpeechRecognition));
  }, []);

  const clearSilenceTimer = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  const stopListening = useCallback(() => {
    clearSilenceTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignorar si ya estaba detenido
      }
    }
    setIsListening(false);
    onStop?.();
  }, [onStop]);

  const startListening = useCallback((currentInputText = '') => {
    const SpeechRecognition =
      typeof window !== 'undefined'
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    if (!SpeechRecognition) {
      setErrorMessage('Tu navegador no soporta dictado por voz.');
      return;
    }

    if (isListening) {
      stopListening();
      return;
    }

    setErrorMessage('');
    baseTextRef.current = currentInputText ? currentInputText.trim() : '';

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;

      // Configuración en español rioplatense / argentino
      recognition.lang = 'es-AR';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let finalTranscript = '';

      recognition.onstart = () => {
        setIsListening(true);
        setErrorMessage('');
      };

      recognition.onresult = (event) => {
        let interimTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const res = event.results[i];
          if (res.isFinal) {
            finalTranscript += (finalTranscript ? ' ' : '') + res[0].transcript.trim();
          } else {
            interimTranscript += res[0].transcript;
          }
        }

        const speechPart = (finalTranscript + (interimTranscript ? ' ' + interimTranscript : '')).trim();
        const base = baseTextRef.current;
        const combined = base ? `${base} ${speechPart}` : speechPart;

        if (combined) {
          onTranscript?.(combined);
        }

        // Auto-silence reset (si el usuario hace pausa de 3.5s tras hablar, cerramos el micro automáticamente)
        clearSilenceTimer();
        if (speechPart) {
          silenceTimerRef.current = setTimeout(() => {
            stopListening();
          }, 3500);
        }
      };

      recognition.onerror = (event) => {
        clearSilenceTimer();
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMessage('Permiso de micrófono denegado. Habilitalo en los ajustes del navegador.');
        } else if (event.error === 'no-speech') {
          // No detectó voz, finalizamos silenciosamente sin error intrusivo
        } else {
          console.warn('[useVoiceInput] Error de reconocimiento:', event.error);
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        clearSilenceTimer();
        setIsListening(false);
        onStop?.();
      };

      recognition.start();
    } catch (err) {
      console.error('[useVoiceInput] Error al iniciar:', err);
      setErrorMessage('No se pudo acceder al micrófono.');
      setIsListening(false);
    }
  }, [isListening, onTranscript, onStop, stopListening]);

  // Desmontaje
  useEffect(() => {
    return () => {
      clearSilenceTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {}
      }
    };
  }, []);

  return {
    isListening,
    isSupported,
    errorMessage,
    startListening,
    stopListening,
  };
}
