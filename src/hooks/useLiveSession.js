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
  const isProcessingTurnRef = useRef(false);
  const handleFinishUserTurnRef = useRef(null);
  const startListeningLoopRef = useRef(null);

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

      // Plan B: Calibración dinámica del piso de ruido ambiente (Noise Floor Tracker)
      let noiseFloor = 0.04;
      let calibrationFrames = 0;
      let speechStartTime = 0;
      let lastVoiceDetectedTime = 0;
      let isVoiceActive = false;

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

        // --- PLAN B: SEGUIMIENTO ADAPTATIVO DEL RUIDO AMBIENTE ---
        if (calibrationFrames < 25) {
          calibrationFrames++;
          noiseFloor = Math.min(0.20, Math.max(0.02, noiseFloor * 0.7 + normalized * 0.3));
        } else if (!isVoiceActive && smoothed < noiseFloor + 0.05) {
          // Adaptación continua muy lenta al ruido blanco constante (ventiladores, aire acondicionado)
          noiseFloor = Math.min(0.20, Math.max(0.02, noiseFloor * 0.995 + normalized * 0.005));
        }

        // Umbrales dinámicos adaptados al entorno sonoro
        const voiceThreshold = Math.max(0.12, noiseFloor + 0.07);
        const silenceThreshold = Math.max(0.05, noiseFloor + 0.035);

        const now = performance.now();

        // --- PLAN A: DETECCIÓN DE ACTIVIDAD DE VOZ (VAD) ---
        if (smoothed > voiceThreshold) {
          if (!isVoiceActive) {
            if (speechStartTime === 0) {
              speechStartTime = now;
            } else if (now - speechStartTime > 130) {
              // Confirmado: el usuario comenzó a hablar (filtra ruidos aislados <130ms)
              isVoiceActive = true;
              hasSpokenRef.current = true;
            }
          }
          lastVoiceDetectedTime = now;
        } else {
          // Si fue un ruido súbito y no se confirmó habla continua, reiniciar contador inicial
          if (!isVoiceActive && speechStartTime !== 0 && now - speechStartTime > 200) {
            speechStartTime = 0;
          }
        }

        // --- PLAN A: DETECCIÓN AUTOMÁTICA DE SILENCIO (MANOS LIBRES ESTILO CHATGPT) ---
        if (isVoiceActive && smoothed <= silenceThreshold && lastVoiceDetectedTime > 0) {
          const silenceDuration = now - lastVoiceDetectedTime;
          const totalSpeechDuration = now - speechStartTime;

          // Solo enviar si el usuario articuló una frase sustancial (>300ms de habla)
          if (totalSpeechDuration > 300) {
            // Umbral de silencio dinámico:
            // - Si ya tenemos texto capturado por WebSpeech: 800ms bastan
            // - Si dependemos de audio grabado (Brave, iOS Safari, etc.): 1000ms
            const requiredSilence = (lastSpokenTextRef.current && lastSpokenTextRef.current.length > 2)
              ? 800
              : 1000;

            if (silenceDuration >= requiredSilence) {
              isVoiceActive = false;
              speechStartTime = 0;
              lastVoiceDetectedTime = 0;

              // Disparar fin de turno automático manos libres
              handleFinishUserTurnRef.current?.(lastSpokenTextRef.current);
              return;
            }
          }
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

  // Detener procesos de audio y silenciar micrófono temporalmente (entre turnos)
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
      webSpeechRef.current.stopListening();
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

  // Liberación total de hardware (al cerrar el modal o desmontar componente)
  const releaseAllHardware = useCallback(() => {
    stopTurnAudio();
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => {
        try { track.stop(); } catch (_) {}
      });
      micStreamRef.current = null;
    }
    try {
      if (recorderRef.current?.isRecording()) {
        recorderRef.current.stop().catch(() => {});
      }
    } catch (_) {}
  }, [stopTurnAudio]);

  // Finalizar turno del usuario y procesar respuesta con IA (100% Manos Libres)
  const handleFinishUserTurn = useCallback(async (textFromWebSpeech = '') => {
    if (isProcessingTurnRef.current || sessionStateRef.current === 'thinking' || sessionStateRef.current === 'speaking') {
      return;
    }

    isProcessingTurnRef.current = true;

    const speechStr = typeof textFromWebSpeech === 'string' ? textFromWebSpeech : '';
    let finalText = (speechStr || lastSpokenTextRef.current || '').trim();

    // 1. Solo si no hay texto de WebSpeech, detener grabador para transcribir con Gemini de respaldo
    if (!finalText && recorderRef.current?.isRecording()) {
      try {
        sessionStateRef.current = 'thinking';
        setSessionState('thinking');
        setUserTranscript('Transcribiendo audio...');
        const audioBlob = await recorderRef.current.stop();
        if (audioBlob && audioBlob.size > 1800) {
          finalText = (await defaultTranscriptionService.transcribe(audioBlob))?.trim();
        }
      } catch (err) {
        console.warn('[useLiveSession] Error en transcripción remota:', err);
      }
    } else if (recorderRef.current?.isRecording()) {
      // Si ya teníamos el texto de WebSpeech, detener el grabador en segundo plano sin bloquear
      recorderRef.current.stop().catch(() => {});
    }

    // Si no hubo voz inteligible o es silencio, continuar escuchando de inmediato
    if (!finalText || finalText.toUpperCase() === 'SILENCE' || finalText.toUpperCase() === 'NO_SPEECH') {
      isProcessingTurnRef.current = false;
      if (isOpenRef.current && !isMutedRef.current) {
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

    if (liveAbortControllerRef.current) {
      try { liveAbortControllerRef.current.abort(); } catch (_) {}
    }
    const controller = new AbortController();
    liveAbortControllerRef.current = controller;

    // 2. Iniciar inmediatamente el reproductor en modo streaming de oraciones (Pipelining)
    neuralSpeechPlayer.startStream({
      voice: 'es-AR-TomasNeural',
      onStart: () => {
        if (isOpenRef.current) {
          sessionStateRef.current = 'speaking';
          setSessionState('speaking');
        }
      },
      onEnd: () => {
        // Bucle conversacional: Al terminar de hablar, volver a escuchar automáticamente
        isProcessingTurnRef.current = false;
        if (isOpenRef.current && !isMutedRef.current) {
          // Breve delay de 120ms para que decaiga el audio del parlante y no se auto-escuche
          setTimeout(() => {
            if (isOpenRef.current && !isMutedRef.current) {
              startListeningLoopRef.current?.();
            }
          }, 120);
        } else if (isOpenRef.current) {
          sessionStateRef.current = 'idle';
          setSessionState('idle');
        }
      },
      onError: (err) => {
        console.warn('[useLiveSession] Error en reproductor neural:', err);
        isProcessingTurnRef.current = false;
        if (isOpenRef.current && !isMutedRef.current) {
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

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullResponse = '';

      while (true) {
        if (controller.signal.aborted || !isOpenRef.current) break;
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        fullResponse += chunk;

        // PIPELINING DIRECTO: Inyectar chunks al reproductor para sintetizar y reproducir en vuelo
        neuralSpeechPlayer.feedChunk(chunk);
        setAgentTranscript(fullResponse);
      }

      // Notificar al reproductor que el LLM completó su generación
      neuralSpeechPlayer.finishStream();

      if (!isOpenRef.current || controller.signal.aborted) return;

      const withAssistant = [
        ...updatedHistory,
        { role: 'assistant', content: fullResponse },
      ];
      setConversationHistory(withAssistant);
      conversationHistoryRef.current = withAssistant;
    } catch (err) {
      neuralSpeechPlayer.stop();
      isProcessingTurnRef.current = false;
      if (err?.name === 'AbortError' || !isOpenRef.current || controller.signal.aborted) {
        return;
      }
      console.error('[useLiveSession] Error procesando consulta:', err);
      if (isOpenRef.current) {
        setAgentTranscript('Disculpá, tuve una pequeña interrupción. ¿Podés repetirme tu consulta?');
        setTimeout(() => {
          if (isOpenRef.current && !isMutedRef.current) {
            startListeningLoopRef.current?.();
          }
        }, 2200);
      }
    }
  }, [stopTurnAudio]);

  handleFinishUserTurnRef.current = handleFinishUserTurn;

  // Iniciar ciclo de escucha del micrófono con soporte de reactivación 0ms
  const startListeningLoop = useCallback(async () => {
    isProcessingTurnRef.current = false;
    if (isMutedRef.current || !isOpenRef.current) {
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
        if (!isOpenRef.current || isMutedRef.current) {
          stream.getTracks().forEach((t) => {
            try { t.stop(); } catch (_) {}
          });
          return;
        }
        micStreamRef.current = stream;
      } catch (err) {
        console.warn('[useLiveSession] Permiso de micrófono no otorgado:', err);
      }
    } else {
      // Reactivar pistas del stream existente en 0ms sin recargar permisos del navegador
      stream.getTracks().forEach((t) => {
        t.enabled = true;
      });
    }

    if (stream) {
      startMicAnalysis(stream);
    }

    // 2. Iniciar grabador de respaldo reutilizando el mismo stream (cero doble getUserMedia)
    if (stream) {
      try {
        if (!recorderRef.current.isRecording()) {
          await recorderRef.current.start(stream);
        }
      } catch (recErr) {
        console.warn('[useLiveSession] AudioRecorder start:', recErr);
      }
    }

    // 3. Iniciar reconocimiento WebSpeech nativo con VAD adaptativo de ultra-baja latencia
    if (WebSpeechTranscriptionStrategy.isSupported()) {
      const strategy = new WebSpeechTranscriptionStrategy({ lang: 'es-AR' });
      webSpeechRef.current = strategy;

      strategy.startListening({
        onTranscript: (speech, meta = {}) => {
          const clean = (speech || '').trim();
          if (!clean) return;

          hasSpokenRef.current = true;
          lastSpokenTextRef.current = clean;
          setUserTranscript(clean);

          // Reiniciar timer de silencio con timeout adaptativo
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
          }

          // Si es final de oración emitido por el navegador (o signo de pregunta), 750ms
          // Si es texto intermedio en pronunciación, 1050ms
          const endsWithPunctuation = /[.?!]$/.test(clean);
          const silenceDelay = meta.isFinal
            ? (endsWithPunctuation ? 700 : 800)
            : 1050;

          silenceTimerRef.current = setTimeout(() => {
            if (sessionStateRef.current === 'listening') {
              handleFinishUserTurnRef.current?.(clean);
            }
          }, silenceDelay);
        },
        onError: (e) => {
          console.log('[useLiveSession] WebSpeech info:', e?.error);
        },
      });
    }
  }, [startMicAnalysis, stopTurnAudio]);

  startListeningLoopRef.current = startListeningLoop;

  // Manejar interrupción manual (Barge-in / Tocar orbe)
  const handleOrbClick = useCallback(() => {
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

  // Ciclo de inicio al abrir la ventana modal
  useEffect(() => {
    if (isOpen) {
      setIsMuted(false);
      isMutedRef.current = false;
      const timer = setTimeout(() => {
        startListeningLoopRef.current?.();
      }, 250);
      return () => clearTimeout(timer);
    } else {
      releaseAllHardware();
    }
  }, [isOpen, releaseAllHardware]);

  // Limpieza total al desmontar componente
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
