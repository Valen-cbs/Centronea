import { useState, useRef, useEffect, useCallback } from 'react';

/**
 * Hook de Entrada de Voz Profesional y Resiliente para CentroAI.
 * 
 * Capacidades:
 * 1. Solicita permiso explícito con `getUserMedia`.
 * 2. Graba con MediaRecorder y transcribe con Gemini Flash (`/api/transcribe`).
 * 3. En navegadores con dictado en vivo nativo (Chrome/Safari), transcribe en paralelo.
 * 4. Permite detener y enviar automáticamente al presionar la flechita de enviar (`stopListening(true)`).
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
  const liveTextRef = useRef('');
  const shouldAutoSendRef = useRef(false);
  const silenceTimerRef = useRef(null);

  useEffect(() => {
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

  const stopListening = useCallback((autoSend = false) => {
    clearSilenceTimer();
    shouldAutoSendRef.current = autoSend;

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
    if (typeof window === 'undefined') return;

    if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      setErrorMessage('El micrófono requiere conexión segura (HTTPS).');
      return;
    }

    const getUserMediaFn = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices)
      || (navigator.getUserMedia ? (constraints) => new Promise((resolve, reject) => navigator.getUserMedia(constraints, resolve, reject)) : null)
      || (navigator.webkitGetUserMedia ? (constraints) => new Promise((resolve, reject) => navigator.webkitGetUserMedia(constraints, resolve, reject)) : null);

    if (!getUserMediaFn) {
      setErrorMessage('Tu navegador no permite acceso al micrófono.');
      return;
    }

    if (isListening) {
      stopListening(false);
      return;
    }

    setErrorMessage('');
    liveTextRef.current = '';
    shouldAutoSendRef.current = false;
    baseTextRef.current = currentInputText ? currentInputText.trim() : '';

    let stream = null;
    try {
      // Solicitar acceso al micrófono - esto dispara el cartel nativo del navegador si no fue decidido
      stream = await getUserMediaFn({ audio: true });
      streamRef.current = stream;
    } catch (err) {
      console.warn('[useVoiceInput] Error al solicitar micrófono:', err);
      const errName = err?.name || '';
      const errMsg = (err?.message || '').toLowerCase();

      if (errMsg.includes('permissions policy') || errMsg.includes('feature policy')) {
        setErrorMessage('El servidor tiene bloqueado el micrófono mediante Permissions-Policy.');
      } else if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setErrorMessage('El micrófono está bloqueado en tu navegador para este sitio.');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorMessage('No se encontró ningún micrófono conectado en tu dispositivo.');
      } else {
        setErrorMessage('No se pudo acceder al micrófono: ' + (err?.message || errName));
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
          const willAutoSend = shouldAutoSendRef.current;
          const liveText = liveTextRef.current.trim();

          // Si el dictado en vivo ya obtuvo texto, lo usamos inmediatamente
          if (liveText) {
            const base = baseTextRef.current;
            const combined = base ? `${base} ${liveText}` : liveText;
            onTranscript?.(combined, willAutoSend);
            onStop?.();
            return;
          }

          const audioBlob = new Blob(audioChunks, { type: recorderMimeType || 'audio/webm' });
          if (audioBlob.size < 800) {
            // Audio vacío o sin datos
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
                    onTranscript?.(combined, willAutoSend);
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

        recorder.start(250);
      } catch (recErr) {
        console.warn('[useVoiceInput] Error al iniciar MediaRecorder:', recErr);
      }
    }

    // 3. Iniciar reconocimiento en tiempo real si está disponible en el navegador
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
            liveTextRef.current = speechPart;
            const base = baseTextRef.current;
            const combined = base ? `${base} ${speechPart}` : speechPart;
            onTranscript?.(combined, false);

            clearSilenceTimer();
            silenceTimerRef.current = setTimeout(() => {
              stopListening(false);
            }, 4000);
          }
        };

        recognition.onerror = (event) => {
          console.log('[useVoiceInput] Web Speech info/error:', event.error);
        };

        recognition.start();
      } catch (speechErr) {
        console.log('[useVoiceInput] SpeechRecognition start:', speechErr);
      }
    }
  }, [isListening, onTranscript, onStop, stopListening]);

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
    setErrorMessage,
    startListening,
    stopListening,
  };
}
