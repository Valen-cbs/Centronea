import { useState, useEffect, useRef, useCallback } from 'react';
import { neuralSpeechPlayer } from '../services/audio/neuralSpeechPlayer.js';
import { LiveAudioCapture } from '../services/audio/liveAudioCapture.js';
import { runLiveAssistantTurn } from '../services/live/liveConversation.js';
import { SessionTimerRegistry } from '../services/live/sessionTimerRegistry.js';
import { isSilentTranscript, resolveUserTranscript, startLiveCapture } from '../services/live/liveAudioTurn.js';
import { useLiveAudioMonitor } from './useLiveAudioMonitor.js';
import { extractCarIdFromPath } from '../lib/activeCarContext.js';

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
  const [sessionState, setSessionState] = useState(/** @type {import('../types/domain.js').LiveSessionState} */ ('listening'));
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
  const captureRef = useRef(null);
  if (!captureRef.current) captureRef.current = new LiveAudioCapture();
  const silenceTimerRef = useRef(null);
  const liveAbortControllerRef = useRef(null);
  const lastSpokenTextRef = useRef('');
  const sessionStateRef = useRef(sessionState);
  const isMutedRef = useRef(isMuted);
  const isOpenRef = useRef(isOpen);
  const isProcessingTurnRef = useRef(false);
  const handleFinishUserTurnRef = useRef(null);
  const startListeningLoopRef = useRef(null);
  const timerRegistryRef = useRef(null);
  if (!timerRegistryRef.current) {
    timerRegistryRef.current = new SessionTimerRegistry(
      () => !isTerminatedRef.current && isOpenRef.current,
    );
  }

  sessionStateRef.current = sessionState;
  isMutedRef.current = isMuted;
  isOpenRef.current = isOpen;

  // Gestor seguro de temporizadores que previene invocaciones tras cerrar la ventana
  const clearAllTimers = useCallback(() => {
    timerRegistryRef.current.clear();
    if (silenceTimerRef.current) {
      timerRegistryRef.current.cancel(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const safeSetTimeout = useCallback((fn, delay) => {
    return timerRegistryRef.current.schedule(fn, delay);
  }, []);

  const updateVolume = useCallback((volume) => {
    setLiveVolume((previous) => Math.abs(previous - volume) > 0.02 ? volume : previous);
  }, []);
  const finishDetectedSpeech = useCallback((transcript) => {
    handleFinishUserTurnRef.current?.(transcript);
  }, []);
  const { startMicAnalysis, stopMicAnalysis } = useLiveAudioMonitor({
    capture: captureRef.current,
    player: neuralSpeechPlayer,
    activeRef: isOpenRef,
    stateRef: sessionStateRef,
    transcriptRef: lastSpokenTextRef,
    onVolume: updateVolume,
    onSilence: finishDetectedSpeech,
  });

  // Detener procesos de audio temporalmente entre turnos (sin destruir hardware)
  const stopTurnAudio = useCallback(() => {
    if (liveAbortControllerRef.current) {
      try { liveAbortControllerRef.current.abort(); } catch (_) {}
      liveAbortControllerRef.current = null;
    }
    neuralSpeechPlayer.stop();
    stopMicAnalysis();
    if (silenceTimerRef.current) {
      timerRegistryRef.current.cancel(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    captureRef.current.pause();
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

    captureRef.current.dispose();

    setLiveVolume(0);
    setSessionState('idle');
  }, [clearAllTimers]);

  // Finalizar turno del usuario y procesar respuesta con IA (100% Manos Libres)
  const handleFinishUserTurn = useCallback(async (textFromWebSpeech = '') => {
    if (isTerminatedRef.current || !isOpenRef.current) {
      return;
    }
    if (isProcessingTurnRef.current || sessionStateRef.current === 'thinking' || sessionStateRef.current === 'speaking') {
      return;
    }

    isProcessingTurnRef.current = true;

    let finalText = '';
    try {
      finalText = await resolveUserTranscript({
        spokenText: typeof textFromWebSpeech === 'string'
          ? (textFromWebSpeech || lastSpokenTextRef.current) : lastSpokenTextRef.current,
        capture: captureRef.current,
        isActive: () => !isTerminatedRef.current && isOpenRef.current,
        onTranscribing: () => {
          sessionStateRef.current = 'thinking';
          setSessionState('thinking');
          setUserTranscript('Transcribiendo audio...');
        },
      });
    } catch (error) {
      console.warn('[useLiveSession] Error en transcripción remota:', error);
    }

    if (isTerminatedRef.current || !isOpenRef.current) {
      isProcessingTurnRef.current = false;
      return;
    }

    // Si no hubo voz inteligible o es silencio, continuar escuchando de inmediato
    if (isSilentTranscript(finalText)) {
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

    await runLiveAssistantTurn({
      history: conversationHistoryRef.current,
      currentCarId: extractCarIdFromPath(window.location.pathname) || undefined,
      userText: finalText,
      signal: controller.signal,
      player: neuralSpeechPlayer,
      isActive: () => isOpenRef.current && !isTerminatedRef.current,
      canResume: () => isOpenRef.current && !isMutedRef.current && !isTerminatedRef.current,
      schedule: safeSetTimeout,
      onState: (state) => {
        if (state === 'listening-requested') return startListeningLoopRef.current?.();
        sessionStateRef.current = state;
        setSessionState(state);
      },
      onText: setAgentTranscript,
      onHistory: (history) => {
        conversationHistoryRef.current = history;
        setConversationHistory(history);
      },
      onProcessing: (value) => { isProcessingTurnRef.current = value; },
      onError: (error, phase) => {
        if (phase === 'playback') console.warn('[useLiveSession] Error en reproductor neural:', error);
        else {
          console.error('[useLiveSession] Error procesando consulta:', error);
          setAgentTranscript('Disculpá, tuve una pequeña interrupción. ¿Podés repetirme tu consulta?');
        }
      },
    });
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

    try {
      await startLiveCapture({
        capture: captureRef.current,
        startMicAnalysis,
        isActive: () => !isTerminatedRef.current && isOpenRef.current && !isMutedRef.current,
        onTranscript: (clean) => {
          lastSpokenTextRef.current = clean;
          setUserTranscript(clean);
        },
        scheduleFinish: (clean, delay) => {
          if (silenceTimerRef.current) {
            timerRegistryRef.current.cancel(silenceTimerRef.current);
          }
          silenceTimerRef.current = safeSetTimeout(() => {
            if (sessionStateRef.current === 'listening' && !isTerminatedRef.current && isOpenRef.current) {
              handleFinishUserTurnRef.current?.(clean);
            }
          }, delay);
        },
        onRecorderError: (error) => console.warn('[useLiveSession] AudioRecorder start:', error),
        onRecognitionError: (error) => console.log('[useLiveSession] WebSpeech info:', error?.error),
      });
    } catch (error) {
      if (!isTerminatedRef.current && isOpenRef.current) console.warn('[useLiveSession] Micrófono:', error);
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
        if (captureRef.current.recorder?.isRecording()) {
          captureRef.current.recorder.stop().catch(() => {});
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
        timerRegistryRef.current.cancel(timer);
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
