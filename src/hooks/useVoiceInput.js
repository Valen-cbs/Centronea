import { useState, useRef, useEffect, useCallback } from 'react';

/**
 * Hook de Entrada de Voz Profesional y Resiliente para CentroAI.
 * 
 * Estrategia Híbrida:
 * 1. Solicita permiso explícito al navegador mediante `navigator.mediaDevices.getUserMedia` (garantiza el diálogo nativo).
 * 2. Si el navegador soporta dictado en vivo (Chrome/Safari), transcribe en tiempo real.
 * 3. En paralelo, graba con MediaRecorder: si el dictado en vivo falla o está bloqueado (Brave/Linux/Firefox),
 *    transcribe el audio directamente mediante la API de Gemini en `/api/transcribe`.
 */
export function useVoiceInput({ onTranscript, onStop }) {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const recognitionRef = useRef(null);
  const baseTextRef = useRef('');
  const hadLiveTranscriptionRef = useRef(false);
  const silenceTimerRef = useRef(null);

  useEffect(() => {
    // Verificación de capacidades básicas
    const hasMedia = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
    const hasSpeech = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    const hasRecorder = typeof window !== 'undefined' && Boolean(window.MediaRecorder);

    setIsSupported(hasMedia && (hasSpeech || hasRecorder));
  }, []);

  const clearSilenceTimer = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  const stopListening = useCallback(() => {
    clearSilenceTimer();

    // Detener reconocimiento en vivo
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }

    // Detener grabador de audio
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }

    // Liberar hardware del micrófono inmediatamente
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    setIsListening(false);
  }, []);

  const startListening = useCallback(async (currentInputText = '') => {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('Tu navegador no permite acceso al micrófono.');
      return;
    }

    if (isListening) {
      stopListening();
      return;
    }

    setErrorMessage('');
    hadLiveTranscriptionRef.current = false;
    baseTextRef.current = currentInputText ? currentInputText.trim() : '';

    let stream = null;
    try {
      // 1. FORZAR el diálogo nativo de permisos del navegador
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
    } catch (err) {
      console.warn('[useVoiceInput] Error al solicitar micrófono:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setErrorMessage('Permiso bloqueado. Para hablar, hacé clic en el candado/ícono de sitio de la barra de direcciones y permití el micrófono.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setErrorMessage('No se encontró ningún micrófono conectado en tu dispositivo.');
      } else {
        setErrorMessage('No se pudo acceder al micrófono: ' + (err.message || err.name));
      }
      setIsListening(false);
      return;
    }

    setIsListening(true);

    // 2. Iniciar Grabador de Audio (MediaRecorder) como garantía universal
    const audioChunks = [];
    let recorderMimeType = '';

    if (typeof window.MediaRecorder !== 'undefined') {
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        recorderMimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/webm')) {
        recorderMimeType = 'audio/webm';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        recorderMimeType = 'audio/mp4';
      }

      try {
        const recorder = new MediaRecorder(stream, recorderMimeType ? { mimeType: recorderMimeType } : undefined);
        recorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunks.push(event.data);
          }
        };

        recorder.onstop = async () => {
          // Si el dictado en vivo ya transcribió el texto con éxito, no necesitamos enviar a la API
          if (hadLiveTranscriptionRef.current) {
            onStop?.();
            return;
          }

          const audioBlob = new Blob(audioChunks, { type: recorderMimeType || 'audio/webm' });
          if (audioBlob.size < 800) {
            // Audio vacío o muy corto
            onStop?.();
            return;
          }

          // Transcribir mediante la API de Gemini
          setIsProcessing(true);
          try {
            const reader = new FileReader();
            reader.onloadend = async () => {
              const base64Data = (reader.result || '').toString().split(',')[1];
              if (!base64Data) {
                setIsProcessing(false);
                onStop?.();
                return;
              }

              try {
                const res = await fetch('/api/transcribe', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    audio: base64Data,
                    mimeType: audioBlob.type || 'audio/webm',
                  }),
                });

                if (res.ok) {
                  const data = await res.json();
                  if (data.text) {
                    const base = baseTextRef.current;
                    const combined = base ? `${base} ${data.text}` : data.text;
                    onTranscript?.(combined);
                  }
                }
              } catch (apiErr) {
                console.error('[useVoiceInput] Error en /api/transcribe:', apiErr);
              } finally {
                setIsProcessing(false);
                onStop?.();
              }
            };
            reader.readAsDataURL(audioBlob);
          } catch (blobErr) {
            console.error('[useVoiceInput] Error leyendo blob de audio:', blobErr);
            setIsProcessing(false);
            onStop?.();
          }
        };

        recorder.start(250); // Emitir chunks cada 250ms
      } catch (recErr) {
        console.warn('[useVoiceInput] Error al iniciar MediaRecorder:', recErr);
      }
    }

    // 3. Iniciar reconocimiento en tiempo real si el navegador lo tiene disponible
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognitionRef.current = recognition;

        recognition.lang = 'es-AR';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        let finalTranscript = '';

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
          if (speechPart) {
            hadLiveTranscriptionRef.current = true;
            const base = baseTextRef.current;
            const combined = base ? `${base} ${speechPart}` : speechPart;
            onTranscript?.(combined);

            // Auto-pausa tras 4 segundos de silencio
            clearSilenceTimer();
            silenceTimerRef.current = setTimeout(() => {
              stopListening();
            }, 4000);
          }
        };

        recognition.onerror = (event) => {
          // Si Web Speech falla (ej: Brave o Linux Chromium que bloquean Google Speech),
          // NO mostramos error de permiso porque MediaRecorder está grabando y Gemini transcribirá al parar.
          console.log('[useVoiceInput] Web Speech info/error:', event.error);
        };

        recognition.start();
      } catch (speechErr) {
        console.log('[useVoiceInput] SpeechRecognition start:', speechErr);
      }
    }
  }, [isListening, onTranscript, onStop, stopListening]);

  // Limpieza al desmontar
  useEffect(() => {
    return () => {
      clearSilenceTimer();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {}
      }
    };
  }, []);

  return {
    isListening,
    isProcessing,
    isSupported,
    errorMessage,
    startListening,
    stopListening,
  };
}
