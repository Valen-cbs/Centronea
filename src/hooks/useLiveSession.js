import { useState, useEffect, useRef, useCallback } from 'react';
import { chatApi } from '../lib/apiClient.js';
import { neuralSpeechPlayer } from '../services/audio/neuralSpeechPlayer.js';
import { AudioRecorder } from '../services/audio/audioRecorder.js';
import { defaultTranscriptionService, WebSpeechTranscriptionStrategy } from '../services/audio/transcriptionService.js';
import { VoiceActivityDetector } from '../services/audio/voiceActivityDetector.js';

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

  // Flags de seguridad atómica para evitar ejecuciones fantasma en segundo plano
  const isTerminatedRef = useRef(!isOpen);
  const activeTimersRef = useRef(new Set());
  const webSpeechRef = useRef(null);
  const recorderRef = useRef(new AudioRecorder());
  const vadRef = useRef(new VoiceActivityDetector());
  const micStreamRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const liveAbortControllerRef = useRef(null);
  const hasSpokenRef = useRef(false);
  const lastSpokenTextRef = useRef('');
  const sessionStateRef = useRef(sessionState);
  const isMutedRef = useRef(isMuted);
  const isOpenRef = useRef(isOpen);
  const isProcessingTurnRef = useRef(false);
  const handleFinishUserTurnRef = useRef(null);
  const startListeningLoopRef = useRef(null);

  sessionStateRef.current = sessionState;
  isMutedRef.current = isMuted;
  isOpenRef.current = isOpen;

  // Gestor seguro de temporizadores que previene invocaciones tras cerrar la ventana
  const clearAllTimers = useCallback(() => {
    activeTimersRef.current.forEach((id) => clearTimeout(id));
    activeTimersRef.current.clear();
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const safeSetTimeout = useCallback((fn, delay) => {
    if (isTerminatedRef.current || !isOpenRef.current) return null;
    const id = setTimeout(() => {
      activeTimersRef.current.delete(id);
      if (!isTerminatedRef.current && isOpenRef.current) {
        fn();
      }
    }, delay);
    activeTimersRef.current.add(id);
    return id;
  }, []);

  // Suscribir el volumen del orbe al reproductor de voz cuando CentroAI está hablando
  useEffect(() => {
    const unsubscribe = neuralSpeechPlayer.onVolume((vol) => {
      if (!isTerminatedRef.current && isOpenRef.current && sessionStateRef.current === 'speaking') {
        setLiveVolume((prev) => (Math.abs(vol - prev) > 0.02 ? vol : prev));
      }
    });
    return unsubscribe;
  }, []);

  // Monitor del nivel del micrófono del usuario y VAD desacoplado
  const stopMicAnalysis = useCallback(() => {
    try {
      vadRef.current.stop();
    } catch (_) {}
  }, []);

  const startMicAnalysis = useCallback((stream) => {
    if (isTerminatedRef.current || !isOpenRef.current || sessionStateRef.current !== 'listening' || isMutedRef.current) {
      return;
    }

    vadRef.current.start({
      stream,
      audioCtx: neuralSpeechPlayer.getAudioContext(),
      onVolume: (vol) => {
        if (!isTerminatedRef.current && isOpenRef.current) {
          setLiveVolume((prev) => (Math.abs(prev - vol) > 0.02 ? vol : prev));
        }
      },
      onSpeechStart: () => {
        if (!isTerminatedRef.current && isOpenRef.current) {
          hasSpokenRef.current = true;
        }
      },
      onSilenceDetected: (transcript) => {
        if (!isTerminatedRef.current && isOpenRef.current) {
          handleFinishUserTurnRef.current?.(transcript || lastSpokenTextRef.current);
        }
      },
      getTranscript: () => lastSpokenTextRef.current,
    });
  }, []);

  // Detener procesos de audio temporalmente entre turnos (sin destruir hardware)
  const stopTurnAudio = useCallback(() => {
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
      try {
        webSpeechRef.current.abortListening();
      } catch (_) {}
      webSpeechRef.current = null;
    }
    // Pausar pistas para evitar retroalimentación sin destruir el hardware en móviles
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => {
        track.enabled = false;
      });
    }
    setLiveVolume(0);
  }, [stopMicAnalysis]);

  // Liberación total de hardware y terminación instantánea e irrevocable del servicio
  const releaseAllHardware = useCallback(() => {
    // 1. Bloquear de inmediato cualquier ejecución asíncrona o loop en vuelo
    isTerminatedRef.current = true;
    isOpenRef.current = false;
    isProcessingTurnRef.current = false;

    // 2. Limpiar todos los temporizadores encolados
    clearAllTimers();

    // 3. Abortar streaming de red y transcripción remota inmediatamente
    if (liveAbortControllerRef.current) {
      try { liveAbortControllerRef.current.abort(); } catch (_) {}
      liveAbortControllerRef.current = null;
    }

    // 4. Detener y silenciar el reproductor de voz neural y vaciar cola
    neuralSpeechPlayer.stop();

    // 5. Abortar el reconocimiento de voz nativo (Web Speech API)
    if (webSpeechRef.current) {
      try {
        webSpeechRef.current.abortListening();
      } catch (_) {}
      webSpeechRef.current = null;
    }

    // 6. Detener el detector de actividad de voz (VAD)
    stopMicAnalysis();

    // 7. Apagar y liberar de inmediato el hardware del micrófono (apaga punto rojo del navegador)
    if (micStreamRef.current) {
      try {
        micStreamRef.current.getTracks().forEach((track) => {
          try {
            track.enabled = false;
            track.stop();
          } catch (_) {}
        });
      } catch (_) {}
      micStreamRef.current = null;
    }

    // 8. Cancelar grabador de respaldo y liberar sus pistas
    try {
      if (recorderRef.current) {
        recorderRef.current.cancel();
      }
    } catch (_) {}

    setLiveVolume(0);
    setSessionState('idle');
  }, [clearAllTimers, stopMicAnalysis]);

  // Finalizar turno del usuario y procesar respuesta con IA (100% Manos Libres)
  const handleFinishUserTurn = useCallback(async (textFromWebSpeech = '') => {
    if (isTerminatedRef.current || !isOpenRef.current) {
      return;
    }
    if (isProcessingTurnRef.current || sessionStateRef.current === 'thinking' || sessionStateRef.current === 'speaking') {
      return;
    }

    isProcessingTurnRef.current = true;

    const speechStr = typeof textFromWebSpeech === 'string' ? textFromWebSpeech : '';
    let finalText = (speechStr || lastSpokenTextRef.current || '').trim();

    // 1. Solo si no hay texto de WebSpeech, detener grabador para transcribir con Gemini de respaldo
    if (!finalText && recorderRef.current?.isRecording()) {
      try {
        if (isTerminatedRef.current || !isOpenRef.current) {
          isProcessingTurnRef.current = false;
          return;
        }
        sessionStateRef.current = 'thinking';
        setSessionState('thinking');
        setUserTranscript('Transcribiendo audio...');
        const audioBlob = await recorderRef.current.stop();
        if (isTerminatedRef.current || !isOpenRef.current) {
          isProcessingTurnRef.current = false;
          return;
        }
        if (audioBlob && audioBlob.size > 1800) {
          finalText = (await defaultTranscriptionService.transcribe(audioBlob))?.trim();
        }
      } catch (err) {
        console.warn('[useLiveSession] Error en transcripción remota:', err);
      }
    } else if (recorderRef.current?.isRecording()) {
      recorderRef.current.stop().catch(() => {});
    }

    if (isTerminatedRef.current || !isOpenRef.current) {
      isProcessingTurnRef.current = false;
      return;
    }

    // Si no hubo voz inteligible o es silencio, continuar escuchando de inmediato
    if (!finalText || finalText.toUpperCase() === 'SILENCE' || finalText.toUpperCase() === 'NO_SPEECH') {
      isProcessingTurnRef.current = false;
      if (isOpenRef.current && !isMutedRef.current && !isTerminatedRef.current) {
        startListeningLoopRef.current?.();
      }
      return;
    }

    // Confirmado que hay consulta del usuario: pausar captura y pasar a pensar
    stopTurnAudio();
    sessionStateRef.current = 'thinking';
    setSessionState('thinking');
    setUserTranscript(finalText);
    setAgentTranscript('Consultando...');

    if (isTerminatedRef.current || !isOpenRef.current) {
      isProcessingTurnRef.current = false;
      return;
    }

    if (liveAbortControllerRef.current) {
      try { liveAbortControllerRef.current.abort(); } catch (_) {}
    }
    const controller = new AbortController();
    liveAbortControllerRef.current = controller;

    // 2. Iniciar inmediatamente el reproductor en modo streaming de oraciones (Pipelining)
    neuralSpeechPlayer.startStream({
      voice: 'es-AR-TomasNeural',
      onStart: () => {
        if (isOpenRef.current && !isTerminatedRef.current) {
          sessionStateRef.current = 'speaking';
          setSessionState('speaking');
        }
      },
      onEnd: () => {
        isProcessingTurnRef.current = false;
        if (isOpenRef.current && !isMutedRef.current && !isTerminatedRef.current) {
          safeSetTimeout(() => {
            if (isOpenRef.current && !isMutedRef.current && !isTerminatedRef.current) {
              startListeningLoopRef.current?.();
            }
          }, 120);
        } else if (isOpenRef.current && !isTerminatedRef.current) {
          sessionStateRef.current = 'idle';
          setSessionState('idle');
        }
      },
      onError: (err) => {
        console.warn('[useLiveSession] Error en reproductor neural:', err);
        isProcessingTurnRef.current = false;
        if (isOpenRef.current && !isMutedRef.current && !isTerminatedRef.current) {
          startListeningLoopRef.current?.();
        }
      },
    });

    // 3. Consultar a Gemini / Groq (/api/chat) con streaming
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

      if (controller.signal.aborted || !isOpenRef.current || isTerminatedRef.current) {
        neuralSpeechPlayer.stop();
        isProcessingTurnRef.current = false;
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullResponse = '';

      while (true) {
        if (controller.signal.aborted || !isOpenRef.current || isTerminatedRef.current) {
          try { await reader.cancel(); } catch (_) {}
          break;
        }
        const { value, done } = await reader.read();
        if (done) break;
        if (controller.signal.aborted || !isOpenRef.current || isTerminatedRef.current) {
          try { await reader.cancel(); } catch (_) {}
          break;
        }
        const chunk = decoder.decode(value, { stream: true });
        fullResponse += chunk;

        // PIPELINING DIRECTO: Inyectar chunks al reproductor para sintetizar y reproducir en vuelo
        neuralSpeechPlayer.feedChunk(chunk);
        setAgentTranscript(fullResponse);
      }

      // Notificar al reproductor que el LLM completó su generación
      if (controller.signal.aborted || !isOpenRef.current || isTerminatedRef.current) {
        neuralSpeechPlayer.stop();
        isProcessingTurnRef.current = false;
        return;
      }

      neuralSpeechPlayer.finishStream();

      const withAssistant = [
        ...updatedHistory,
        { role: 'assistant', content: fullResponse },
      ];
      setConversationHistory(withAssistant);
      conversationHistoryRef.current = withAssistant;
    } catch (err) {
      neuralSpeechPlayer.stop();
      isProcessingTurnRef.current = false;
      if (err?.name === 'AbortError' || !isOpenRef.current || controller.signal.aborted || isTerminatedRef.current) {
        return;
      }
      console.error('[useLiveSession] Error procesando consulta:', err);
      if (isOpenRef.current && !isTerminatedRef.current) {
        setAgentTranscript('Disculpá, tuve una pequeña interrupción. ¿Podés repetirme tu consulta?');
        safeSetTimeout(() => {
          if (isOpenRef.current && !isMutedRef.current && !isTerminatedRef.current) {
            startListeningLoopRef.current?.();
          }
        }, 2200);
      }
    }
  }, [stopTurnAudio, safeSetTimeout]);

  handleFinishUserTurnRef.current = handleFinishUserTurn;

  // Iniciar ciclo de escucha del micrófono con soporte de reactivación 0ms
  const startListeningLoop = useCallback(async () => {
    if (isTerminatedRef.current || !isOpenRef.current) {
      return;
    }

    isProcessingTurnRef.current = false;
    if (isMutedRef.current) {
      sessionStateRef.current = 'muted';
      setSessionState('muted');
      return;
    }

    stopTurnAudio();
    sessionStateRef.current = 'listening';
    setSessionState('listening');
    setUserTranscript('');
    lastSpokenTextRef.current = '';
    hasSpokenRef.current = false;

    // 1. Obtener stream con cancelación de eco y supresión de ruido (o reactivar existente)
    let stream = micStreamRef.current;
    if (!stream || !stream.active) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        // Verificación estricta post-await: ¿El usuario cerró el modal mientras el navegador pedía permiso?
        if (isTerminatedRef.current || !isOpenRef.current || isMutedRef.current) {
          stream.getTracks().forEach((t) => {
            try {
              t.enabled = false;
              t.stop();
            } catch (_) {}
          });
          return;
        }
        micStreamRef.current = stream;
      } catch (err) {
        if (isTerminatedRef.current || !isOpenRef.current) return;
        console.warn('[useLiveSession] Permiso de micrófono no otorgado:', err);
        return;
      }
    } else {
      if (isTerminatedRef.current || !isOpenRef.current) {
        stream.getTracks().forEach((t) => {
          try {
            t.enabled = false;
            t.stop();
          } catch (_) {}
        });
        micStreamRef.current = null;
        return;
      }
      // Reactivar pistas del stream existente en 0ms sin recargar permisos del navegador
      stream.getTracks().forEach((t) => {
        t.enabled = true;
      });
    }

    if (isTerminatedRef.current || !isOpenRef.current) {
      if (stream) {
        stream.getTracks().forEach((t) => {
          try {
            t.enabled = false;
            t.stop();
          } catch (_) {}
        });
      }
      micStreamRef.current = null;
      return;
    }

    if (stream) {
      startMicAnalysis(stream);
    }

    // 2. Iniciar grabador de respaldo reutilizando el mismo stream (cero doble getUserMedia)
    if (stream && !isTerminatedRef.current && isOpenRef.current) {
      try {
        if (!recorderRef.current.isRecording()) {
          await recorderRef.current.start(stream);
        }
      } catch (recErr) {
        console.warn('[useLiveSession] AudioRecorder start:', recErr);
      }
    }

    if (isTerminatedRef.current || !isOpenRef.current) {
      try {
        recorderRef.current.cancel();
      } catch (_) {}
      return;
    }

    // 3. Iniciar reconocimiento WebSpeech nativo con VAD adaptativo de ultra-baja latencia
    if (WebSpeechTranscriptionStrategy.isSupported() && !isTerminatedRef.current && isOpenRef.current) {
      const strategy = new WebSpeechTranscriptionStrategy({ lang: 'es-AR' });
      webSpeechRef.current = strategy;

      strategy.startListening({
        onTranscript: (speech, meta = {}) => {
          if (isTerminatedRef.current || !isOpenRef.current) return;

          const clean = (speech || '').trim();
          if (!clean) return;

          hasSpokenRef.current = true;
          lastSpokenTextRef.current = clean;
          setUserTranscript(clean);

          // Reiniciar timer de silencio con timeout adaptativo
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
          }

          const endsWithPunctuation = /[.?!]$/.test(clean);
          const silenceDelay = meta.isFinal
            ? (endsWithPunctuation ? 700 : 800)
            : 1050;

          silenceTimerRef.current = safeSetTimeout(() => {
            if (sessionStateRef.current === 'listening' && !isTerminatedRef.current && isOpenRef.current) {
              handleFinishUserTurnRef.current?.(clean);
            }
          }, silenceDelay);
        },
        onError: (e) => {
          console.log('[useLiveSession] WebSpeech info:', e?.error);
        },
      });
    }
  }, [startMicAnalysis, stopTurnAudio, safeSetTimeout]);

  startListeningLoopRef.current = startListeningLoop;

  // Manejar interrupción manual (Barge-in / Tocar orbe)
  const handleOrbClick = useCallback(() => {
    if (isTerminatedRef.current || !isOpenRef.current) return;
    if (sessionStateRef.current === 'speaking') {
      // Interrumpir a CentroAI de inmediato y escuchar al usuario
      neuralSpeechPlayer.stop();
      startListeningLoopRef.current?.();
    } else if (sessionStateRef.current === 'listening') {
      // Si el usuario quiere forzar el envío manualmente sin esperar la pausa
      handleFinishUserTurnRef.current?.(lastSpokenTextRef.current);
    } else if (sessionStateRef.current === 'muted' || sessionStateRef.current === 'idle') {
      setIsMuted(false);
      isMutedRef.current = false;
      startListeningLoopRef.current?.();
    }
  }, []);

  // Alternar silencio de micrófono de forma atómica y consistente
  const toggleMute = useCallback(() => {
    if (isTerminatedRef.current || !isOpenRef.current) return;
    if (isMuted) {
      // Activar micrófono
      setIsMuted(false);
      isMutedRef.current = false;
      startListeningLoopRef.current?.();
    } else {
      // Silenciar micrófono
      setIsMuted(true);
      isMutedRef.current = true;
      stopTurnAudio();
      try {
        if (recorderRef.current?.isRecording()) {
          recorderRef.current.stop().catch(() => {});
        }
      } catch (_) {}
      sessionStateRef.current = 'muted';
      setSessionState('muted');
    }
  }, [isMuted, stopTurnAudio]);

  // Ciclo de inicio al abrir la ventana modal y terminación al cerrar
  useEffect(() => {
    if (isOpen) {
      isTerminatedRef.current = false;
      isOpenRef.current = true;
      setIsMuted(false);
      isMutedRef.current = false;
      const timer = safeSetTimeout(() => {
        startListeningLoopRef.current?.();
      }, 250);
      return () => {
        if (timer) clearTimeout(timer);
      };
    } else {
      releaseAllHardware();
    }
  }, [isOpen, releaseAllHardware, safeSetTimeout]);

  // Limpieza total obligatoria al desmontar componente
  useEffect(() => {
    return () => {
      releaseAllHardware();
    };
  }, [releaseAllHardware]);

  return {
    sessionState,
    isMuted,
    liveVolume,
    userTranscript,
    agentTranscript,
    handleOrbClick,
    toggleMute,
    handleFinishUserTurn: (text) => handleFinishUserTurnRef.current?.(typeof text === 'string' ? text : lastSpokenTextRef.current),
    stopAllAudio: releaseAllHardware,
    startListeningLoop,
  };
}
