import { useState, useEffect, useRef, useCallback } from 'react';
import { chatApi } from '../lib/apiClient.js';
import { neuralSpeechPlayer } from '../services/audio/neuralSpeechPlayer.js';
import { AudioRecorder } from '../services/audio/audioRecorder.js';
import { defaultTranscriptionService, WebSpeechTranscriptionStrategy } from '../services/audio/transcriptionService.js';

/**
 * useLiveSession - Custom Hook / GRASP Controller para la sesión en vivo de CentroAI.
 * 
 * Responsabilidad:
 * - Orquestar el ciclo de vida conversacional continuo por voz (listening -> thinking -> speaking -> listening).
 * - Manejar el análisis de frecuencia de micrófono para el visualizador del orbe con throttle a 30fps.
 * - Sincronizar WebSpeech API nativo con AudioRecorder de respaldo (Gemini /api/transcribe).
 * - Gestionar el reproductor neuronal de voz argentina ($0 costo) y permitir interrupciones inmediatas (barge-in).
 * - Proveer acciones atómicas para silenciar/activar micrófono y enviar o interrumpir respuestas.
 */
export function useLiveSession({ isOpen, initialMessages = [] }) {
  // Estados del ciclo de vida LIVE: 'listening' | 'thinking' | 'speaking' | 'muted' | 'idle'
  const [sessionState, setSessionState] = useState('listening');
  const [isMuted, setIsMuted] = useState(false);
  const [liveVolume, setLiveVolume] = useState(0);
  const [userTranscript, setUserTranscript] = useState('');
  const [agentTranscript, setAgentTranscript] = useState('¡Hola! Soy CentroAI en vivo. Preguntame lo que quieras de nuestros autos o financiación.');
  const [conversationHistory, setConversationHistory] = useState(() => {
    return initialMessages.filter((m) => m.id !== 'init-1').map((m) => ({
      role: m.role,
      content: m.content,
    }));
  });

  const conversationHistoryRef = useRef(conversationHistory);
  conversationHistoryRef.current = conversationHistory;

  const webSpeechRef = useRef(null);
  const recorderRef = useRef(new AudioRecorder());
  const micStreamRef = useRef(null);
  const micAnalyserRef = useRef(null);
  const micRafRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const liveAbortControllerRef = useRef(null);
  const hasSpokenRef = useRef(false);
  const lastSpokenTextRef = useRef('');
  const sessionStateRef = useRef(sessionState);
  const isMutedRef = useRef(isMuted);
  const isOpenRef = useRef(isOpen);

  sessionStateRef.current = sessionState;
  isMutedRef.current = isMuted;
  isOpenRef.current = isOpen;

  // Suscribir el volumen del orbe al reproductor de voz cuando CentroAI está hablando
  useEffect(() => {
    const unsubscribe = neuralSpeechPlayer.onVolume((vol) => {
      if (sessionStateRef.current === 'speaking') {
        setLiveVolume((prev) => (Math.abs(vol - prev) > 0.02 ? vol : prev));
      }
    });
    return unsubscribe;
  }, []);

  // Monitor del nivel del micrófono del usuario cuando está en 'listening'
  const stopMicAnalysis = useCallback(() => {
    if (micRafRef.current) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
  }, []);

  const startMicAnalysis = useCallback((stream) => {
    stopMicAnalysis();
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx || !stream) return;

      const audioCtx = neuralSpeechPlayer.getAudioContext() || new AudioCtx();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.7;
      source.connect(analyser);
      micAnalyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      let smoothed = 0;
      let lastTime = 0;

      const loop = (timestamp) => {
        if (!isOpenRef.current || sessionStateRef.current !== 'listening' || isMutedRef.current) {
          return;
        }
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(1, avg / 45);

        // Suavizado para que el orbe no vibre caóticamente
        smoothed = smoothed * 0.7 + normalized * 0.3;

        // Detección de volumen de voz para browsers sin WebSpeech
        if (smoothed > 0.18) {
          hasSpokenRef.current = true;
        }

        // Throttle a ~30fps para mantener la UI a 60fps sin sobrecargar React
        if (timestamp - lastTime > 33) {
          lastTime = timestamp;
          const rounded = Number(smoothed.toFixed(2));
          setLiveVolume((prev) => (Math.abs(prev - rounded) > 0.02 ? rounded : prev));
        }

        micRafRef.current = requestAnimationFrame(loop);
      };
      micRafRef.current = requestAnimationFrame(loop);
    } catch (e) {
      console.warn('[useLiveSession] Error en análisis de micrófono:', e);
    }
  }, [stopMicAnalysis]);

  // Detener todos los procesos de audio y micrófono
  const stopAllAudio = useCallback(() => {
    if (liveAbortControllerRef.current) {
      try { liveAbortControllerRef.current.abort(); } catch (_) {}
      liveAbortControllerRef.current = null;
    }
    neuralSpeechPlayer.stop();
    stopMicAnalysis();
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (webSpeechRef.current) {
      webSpeechRef.current.stopListening();
      webSpeechRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => {
        try { track.stop(); } catch (_) {}
      });
      micStreamRef.current = null;
    }
    setLiveVolume(0);
  }, [stopMicAnalysis]);

  // Finalizar turno del usuario y procesar respuesta con IA
  const handleFinishUserTurn = useCallback(async (textFromWebSpeech = '') => {
    if (sessionStateRef.current === 'thinking' || sessionStateRef.current === 'speaking') {
      return;
    }

    // 1. Detener grabador si estaba activo para obtener audioBlob
    let audioBlob = null;
    try {
      if (recorderRef.current?.isRecording()) {
        audioBlob = await recorderRef.current.stop();
      }
    } catch (e) {
      console.warn('[useLiveSession] Error deteniendo grabador:', e);
    }

    const speechStr = typeof textFromWebSpeech === 'string' ? textFromWebSpeech : '';
    let finalText = (speechStr || lastSpokenTextRef.current || '').trim();

    // 2. Si WebSpeech no dio texto pero se grabó audio en el micrófono, transcribir con Gemini (/api/transcribe)
    if (!finalText && audioBlob && audioBlob.size > 2000) {
      try {
        setSessionState('thinking');
        setUserTranscript('Transcribiendo audio...');
        finalText = (await defaultTranscriptionService.transcribe(audioBlob))?.trim();
      } catch (err) {
        console.warn('[useLiveSession] Error en transcripción remota:', err);
      }
    }

    // Si no hubo voz inteligible o es silencio, continuar escuchando sin parpadear
    if (!finalText || finalText.toUpperCase() === 'SILENCE' || finalText.toUpperCase() === 'NO_SPEECH') {
      if (sessionStateRef.current !== 'listening' && isOpenRef.current && !isMutedRef.current) {
        setSessionState('listening');
      }
      try {
        if (!recorderRef.current?.isRecording() && isOpenRef.current && !isMutedRef.current) {
          recorderRef.current.start().catch(() => {});
        }
      } catch (_) {}
      return;
    }

    // Confirmado que hay consulta del usuario: detener captura y pasar a pensar
    stopAllAudio();
    setSessionState('thinking');
    setUserTranscript(finalText);
    setAgentTranscript('Consultando catálogo...');

    if (liveAbortControllerRef.current) {
      try { liveAbortControllerRef.current.abort(); } catch (_) {}
    }
    const controller = new AbortController();
    liveAbortControllerRef.current = controller;

    // 3. Consultar a Gemini (/api/chat)
    const updatedHistory = [
      ...conversationHistoryRef.current,
      { role: 'user', content: finalText },
    ];
    setConversationHistory(updatedHistory);
    conversationHistoryRef.current = updatedHistory;

    try {
      const response = await chatApi.streamChat({
        messages: updatedHistory,
        sessionId: 'live-voice-session',
        signal: controller.signal,
      });

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullResponse = '';

      while (true) {
        if (controller.signal.aborted || !isOpenRef.current) break;
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        fullResponse += chunk;
      }

      if (!isOpenRef.current || controller.signal.aborted) return;

      setAgentTranscript(fullResponse);
      const withAssistant = [
        ...updatedHistory,
        { role: 'assistant', content: fullResponse },
      ];
      setConversationHistory(withAssistant);
      conversationHistoryRef.current = withAssistant;

      // 4. Hablar en voz alta con voz ultra-realista argentina (Azure Neural $0 costo)
      await neuralSpeechPlayer.play(fullResponse, {
        voice: 'es-AR-TomasNeural',
        onStart: () => {
          if (isOpenRef.current) {
            setSessionState('speaking');
          }
        },
        onEnd: () => {
          // Bucle conversacional: Al terminar de hablar, volver a escuchar automáticamente
          if (isOpenRef.current && !isMutedRef.current) {
            startListeningLoop();
          } else if (isOpenRef.current) {
            setSessionState('idle');
          }
        },
        onError: (err) => {
          console.warn('[useLiveSession] Error en reproductor:', err);
          if (isOpenRef.current && !isMutedRef.current) {
            startListeningLoop();
          }
        },
      });
    } catch (err) {
      if (err?.name === 'AbortError' || !isOpenRef.current || controller.signal.aborted) {
        return;
      }
      console.error('[useLiveSession] Error procesando consulta:', err);
      if (isOpenRef.current) {
        setAgentTranscript('Disculpá, tuve una pequeña interrupción. ¿Podés repetirme tu consulta?');
        setTimeout(() => {
          if (isOpenRef.current && !isMutedRef.current) {
            startListeningLoop();
          }
        }, 2200);
      }
    }
  }, [stopAllAudio]);

  // Iniciar ciclo de escucha del micrófono
  const startListeningLoop = useCallback(async () => {
    if (isMutedRef.current || !isOpenRef.current) {
      setSessionState('muted');
      return;
    }

    stopAllAudio();
    setSessionState('listening');
    setUserTranscript('');
    lastSpokenTextRef.current = '';
    hasSpokenRef.current = false;

    // 1. Obtener stream de audio para el visualizador reactivo del Orbe
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isOpenRef.current || isMutedRef.current) {
        stream.getTracks().forEach((t) => {
          try { t.stop(); } catch (_) {}
        });
        return;
      }
      micStreamRef.current = stream;
      startMicAnalysis(stream);
    } catch (err) {
      console.warn('[useLiveSession] Permiso de micrófono no otorgado:', err);
    }

    // 2. Iniciar grabador de audio de respaldo (AudioRecorder)
    try {
      if (!recorderRef.current.isRecording()) {
        await recorderRef.current.start();
      }
    } catch (recErr) {
      console.warn('[useLiveSession] AudioRecorder start:', recErr);
    }

    // 3. Iniciar reconocimiento WebSpeech (si el navegador lo soporta)
    if (WebSpeechTranscriptionStrategy.isSupported()) {
      const strategy = new WebSpeechTranscriptionStrategy({ lang: 'es-AR' });
      webSpeechRef.current = strategy;

      strategy.startListening({
        onTranscript: (speech) => {
          const clean = (speech || '').trim();
          if (!clean) return;

          hasSpokenRef.current = true;
          lastSpokenTextRef.current = clean;
          setUserTranscript(clean);

          // Reiniciar timer de silencio: 2.0s tras dejar de hablar dispara la respuesta automáticamente
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
          }
          silenceTimerRef.current = setTimeout(() => {
            if (sessionStateRef.current === 'listening') {
              handleFinishUserTurn(clean);
            }
          }, 2000);
        },
        onError: (e) => {
          console.log('[useLiveSession] WebSpeech info:', e?.error);
        },
      });
    }
  }, [handleFinishUserTurn, startMicAnalysis, stopAllAudio]);

  // Manejar interrupción (Barge-in / Tocar orbe)
  const handleOrbClick = useCallback(() => {
    if (sessionStateRef.current === 'speaking') {
      // Interrumpir a CentroAI de inmediato y escuchar al usuario
      neuralSpeechPlayer.stop();
      startListeningLoop();
    } else if (sessionStateRef.current === 'listening') {
      // Si el usuario ya habló o quiere forzar el envío, terminar turno de inmediato
      handleFinishUserTurn(lastSpokenTextRef.current);
    } else if (sessionStateRef.current === 'muted' || sessionStateRef.current === 'idle') {
      setIsMuted(false);
      isMutedRef.current = false;
      startListeningLoop();
    }
  }, [handleFinishUserTurn, startListeningLoop]);

  // Alternar silencio de micrófono de forma atómica y consistente
  const toggleMute = useCallback(() => {
    if (isMuted) {
      // Activar micrófono
      setIsMuted(false);
      isMutedRef.current = false;
      startListeningLoop();
    } else {
      // Silenciar micrófono
      setIsMuted(true);
      isMutedRef.current = true;
      stopAllAudio();
      try {
        if (recorderRef.current?.isRecording()) {
          recorderRef.current.stop().catch(() => {});
        }
      } catch (_) {}
      setSessionState('muted');
    }
  }, [isMuted, startListeningLoop, stopAllAudio]);

  // Ciclo de inicio al abrir la ventana modal
  useEffect(() => {
    if (isOpen) {
      setIsMuted(false);
      isMutedRef.current = false;
      const timer = setTimeout(() => {
        startListeningLoop();
      }, 250);
      return () => clearTimeout(timer);
    } else {
      stopAllAudio();
      try {
        if (recorderRef.current?.isRecording()) {
          recorderRef.current.stop().catch(() => {});
        }
      } catch (_) {}
    }
  }, [isOpen, startListeningLoop, stopAllAudio]);

  // Limpieza al desmontar
  useEffect(() => {
    return () => {
      stopAllAudio();
      try {
        if (recorderRef.current?.isRecording()) {
          recorderRef.current.stop().catch(() => {});
        }
      } catch (_) {}
    };
  }, [stopAllAudio]);

  return {
    sessionState,
    isMuted,
    liveVolume,
    userTranscript,
    agentTranscript,
    handleOrbClick,
    toggleMute,
    handleFinishUserTurn: (text) => handleFinishUserTurn(typeof text === 'string' ? text : lastSpokenTextRef.current),
    stopAllAudio,
    startListeningLoop,
  };
}
