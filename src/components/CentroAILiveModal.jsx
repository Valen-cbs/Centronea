import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Mic, 
  MicOff, 
  Sparkles, 
  Radio, 
  Square, 
  Volume2, 
  Bot,
  Send
} from 'lucide-react';
import NeuralVoiceOrb from './NeuralVoiceOrb.jsx';
import { neuralSpeechPlayer } from '../services/audio/neuralSpeechPlayer.js';
import { AudioRecorder } from '../services/audio/audioRecorder.js';
import { defaultTranscriptionService, WebSpeechTranscriptionStrategy } from '../services/audio/transcriptionService.js';

/**
 * CentroAILiveModal
 * Pantalla dedicada futurista "CentroAI LIVE" para interacción por voz pura manos libres ($0 costo).
 * 
 * Principios:
 * 1. 100% Manos Libres: Sin cuadro de texto para escribir. Solo interacción por voz natural.
 * 2. Orbe Neuronal Relumbrante: Visualizador dinámico con morphing fluido que reacciona al micrófono y al habla de CentroAI.
 * 3. Bucle Conversacional Continuo: Escucha -> Transcribe (WebSpeech o Gemini) -> Consulta catálogo -> Habla con voz neuronal argentina -> Vuelve a escuchar automáticamente.
 * 4. Silenciar / Activar Micrófono: Conmutación atómica instantánea sin estados congelados.
 * 5. Barge-in Inmediato: Tocar el orbe o hacer clic en "Interrumpir" corta la voz al instante y reanuda la escucha.
 */
export default function CentroAILiveModal({
  isOpen,
  onClose,
  initialMessages = [],
}) {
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
        setLiveVolume(vol);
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
      const loop = () => {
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
        setLiveVolume(normalized);

        // Detección de volumen de voz para browsers sin WebSpeech
        if (normalized > 0.18) {
          hasSpokenRef.current = true;
        }

        micRafRef.current = requestAnimationFrame(loop);
      };
      micRafRef.current = requestAnimationFrame(loop);
    } catch (e) {
      console.warn('[CentroAILive] Error en análisis de micrófono:', e);
    }
  }, [stopMicAnalysis]);

  // Detener todos los procesos de audio y micrófono
  const stopAllAudio = useCallback(() => {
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

    // 1. Detener grabador si estaba activo
    let audioBlob = null;
    try {
      if (recorderRef.current?.isRecording()) {
        audioBlob = await recorderRef.current.stop();
      }
    } catch (e) {
      console.warn('[CentroAILive] Error deteniendo grabador:', e);
    }

    stopAllAudio();
    setSessionState('thinking');

    let finalText = (textFromWebSpeech || lastSpokenTextRef.current || '').trim();

    // 2. Si WebSpeech no dio texto pero se grabó audio en el micrófono, transcribir con Gemini (/api/transcribe)
    if (!finalText && audioBlob && audioBlob.size > 2000) {
      try {
        setUserTranscript('Transcribiendo audio...');
        finalText = (await defaultTranscriptionService.transcribe(audioBlob))?.trim();
      } catch (err) {
        console.warn('[CentroAILive] Error en transcripción remota:', err);
      }
    }

    // Si no hubo voz inteligible, volver a escuchar pacientemente
    if (!finalText || finalText.toUpperCase() === 'SILENCE' || finalText.toUpperCase() === 'NO_SPEECH') {
      if (isOpenRef.current && !isMutedRef.current) {
        startListeningLoop();
      } else {
        setSessionState('idle');
      }
      return;
    }

    setUserTranscript(finalText);
    setAgentTranscript('Consultando catálogo...');

    // 3. Consultar a Gemini (/api/chat)
    const updatedHistory = [
      ...conversationHistoryRef.current,
      { role: 'user', content: finalText },
    ];
    setConversationHistory(updatedHistory);
    conversationHistoryRef.current = updatedHistory;

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedHistory,
          sessionId: 'live-voice-session',
        }),
      });

      if (!response.ok) {
        throw new Error('Error al conectar con CentroAI.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullResponse = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        fullResponse += chunk;
      }

      if (!isOpenRef.current) return;

      setAgentTranscript(fullResponse);
      const withAssistant = [
        ...updatedHistory,
        { role: 'assistant', content: fullResponse },
      ];
      setConversationHistory(withAssistant);
      conversationHistoryRef.current = withAssistant;

      // 4. Hablar en voz alta con voz ultra-realista argentina (Azure Neural $0 costo)
      setSessionState('speaking');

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
          console.warn('[CentroAILive] Error en reproductor:', err);
          if (isOpenRef.current && !isMutedRef.current) {
            startListeningLoop();
          }
        },
      });
    } catch (err) {
      console.error('[CentroAILive] Error procesando consulta:', err);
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
      console.warn('[CentroAILive] Permiso de micrófono no otorgado:', err);
    }

    // 2. Iniciar grabador de audio de respaldo (AudioRecorder)
    try {
      if (!recorderRef.current.isRecording()) {
        await recorderRef.current.start();
      }
    } catch (recErr) {
      console.warn('[CentroAILive] AudioRecorder start:', recErr);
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

          // Reiniciar timer de silencio: 1.4s tras dejar de hablar dispara la respuesta automáticamente
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
          }
          silenceTimerRef.current = setTimeout(() => {
            if (sessionStateRef.current === 'listening') {
              handleFinishUserTurn(clean);
            }
          }, 1400);
        },
        onError: (e) => {
          console.log('[CentroAILive] WebSpeech info:', e?.error);
        },
      });
    }
  }, [handleFinishUserTurn, startMicAnalysis, stopAllAudio]);

  // Manejar interrupción (Barge-in / Tocar orbe)
  const handleOrbClick = useCallback(() => {
    if (sessionState === 'speaking') {
      // Interrumpir a CentroAI de inmediato y escuchar al usuario
      neuralSpeechPlayer.stop();
      startListeningLoop();
    } else if (sessionState === 'listening') {
      // Si el usuario ya habló o quiere forzar el envío, terminar turno de inmediato
      handleFinishUserTurn(lastSpokenTextRef.current);
    } else if (sessionState === 'muted' || sessionState === 'idle') {
      setIsMuted(false);
      isMutedRef.current = false;
      startListeningLoop();
    }
  }, [sessionState, handleFinishUserTurn, startListeningLoop]);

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

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-2xl p-4 sm:p-6 overflow-hidden"
      >
        {/* Fondo con resplandores cósmicos ambientales */}
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[550px] bg-sky-500/5 rounded-full blur-[100px] pointer-events-none" />

        {/* Ventana Principal */}
        <motion.div
          initial={{ scale: 0.92, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.92, opacity: 0, y: 20 }}
          transition={{ type: 'spring', damping: 25, stiffness: 280 }}
          className="relative w-full max-w-2xl h-[92vh] max-h-[780px] flex flex-col justify-between rounded-3xl border border-white/15 bg-gradient-to-b from-slate-900/90 via-slate-950/95 to-black/95 shadow-2xl backdrop-blur-2xl overflow-hidden p-6 sm:p-8"
        >
          {/* Header Superior */}
          <div className="flex items-center justify-between w-full border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="relative flex items-center justify-center w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-500 to-cyan-400 p-0.5 shadow-lg shadow-sky-500/20">
                <div className="w-full h-full rounded-[14px] bg-slate-950 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-sky-400" />
                </div>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-white tracking-wide">CentroAI</h3>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-red-500/20 text-red-400 border border-red-500/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                    LIVE
                  </span>
                </div>
                <p className="text-xs text-slate-400">Conversación por voz 100% natural</p>
              </div>
            </div>

            {/* Botón Cerrar */}
            <button
              onClick={() => {
                stopAllAudio();
                onClose();
              }}
              className="p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white border border-white/10 transition-all hover:scale-105 active:scale-95 cursor-pointer"
              title="Cerrar modo LIVE"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Área Central: Orbe Neuronal Relumbrante */}
          <div className="flex-1 flex flex-col items-center justify-center py-2 relative">
            <NeuralVoiceOrb
              state={isMuted ? 'muted' : sessionState}
              volume={liveVolume}
              onClick={handleOrbClick}
              size={240}
            />

            {/* Subtítulos Dinámicos en Tiempo Real */}
            <div className="w-full max-w-lg mt-2 min-h-[90px] flex flex-col items-center justify-center text-center px-4">
              <AnimatePresence mode="wait">
                {isMuted ? (
                  <motion.div
                    key="muted-sub"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="space-y-1"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-400 flex items-center justify-center gap-1.5">
                      <MicOff className="w-3.5 h-3.5 text-amber-400" />
                      Micrófono silenciado
                    </p>
                    <p className="text-sm font-medium text-slate-400">
                      Hacé clic abajo en "Activar micrófono" para continuar hablando.
                    </p>
                  </motion.div>
                ) : sessionState === 'listening' ? (
                  <motion.div
                    key="listening-sub"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-1"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center justify-center gap-1.5">
                      <Radio className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
                      Te escucho
                    </p>
                    <p className="text-sm sm:text-base font-medium text-slate-200 line-clamp-2">
                      {userTranscript || 'Hablá y tocá para enviar'}
                    </p>
                  </motion.div>
                ) : sessionState === 'thinking' ? (
                  <motion.div
                    key="thinking-sub"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-1"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-purple-400 flex items-center justify-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 animate-spin text-purple-400" />
                      Consultando catálogo
                    </p>
                    <p className="text-sm sm:text-base font-medium text-slate-300 italic line-clamp-2">
                      "{userTranscript}"
                    </p>
                  </motion.div>
                ) : sessionState === 'speaking' ? (
                  <motion.div
                    key="speaking-sub"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="space-y-1"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-sky-400 flex items-center justify-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 animate-bounce text-sky-400" />
                      CentroAI respondiendo
                    </p>
                    <p className="text-sm sm:text-base font-medium text-slate-100 line-clamp-3">
                      {agentTranscript}
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle-sub"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="space-y-1"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center justify-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                      Listo para escuchar
                    </p>
                    <p className="text-sm font-medium text-slate-300">
                      Tocá de nuevo para consultar
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Barra de Controles Inferior (Pura Interacción Manos Libres - Cero Inputs de Texto) */}
          <div className="w-full border-t border-white/10 pt-5 flex items-center justify-between">
            {/* Botón Silenciar / Activar Mic */}
            <button
              onClick={toggleMute}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl border text-sm font-semibold transition-all cursor-pointer ${
                isMuted
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                  : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
              }`}
            >
              {isMuted ? <MicOff className="w-4 h-4 text-amber-400" /> : <Mic className="w-4 h-4 text-emerald-400" />}
              <span>{isMuted ? 'Activar micrófono' : 'Silenciar micrófono'}</span>
            </button>

            {/* Botón Central de Acción rápida (Interrumpir o Enviar lo dicho) */}
            {sessionState === 'speaking' ? (
              <motion.button
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                onClick={handleOrbClick}
                className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 font-semibold text-sm transition-all shadow-lg shadow-amber-500/10 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Interrumpir</span>
              </motion.button>
            ) : sessionState === 'listening' ? (
              <motion.button
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                onClick={handleOrbClick}
                className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-sky-500/20 text-sky-300 border border-sky-500/40 hover:bg-sky-500/30 font-semibold text-sm transition-all shadow-lg shadow-sky-500/10 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{userTranscript ? 'Enviar consulta' : 'Tocá para enviar'}</span>
              </motion.button>
            ) : null}

            {/* Botón Finalizar Sesión */}
            <button
              onClick={() => {
                stopAllAudio();
                onClose();
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm border border-white/10 transition-all hover:scale-105 active:scale-95 cursor-pointer"
            >
              <span>Finalizar LIVE</span>
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
