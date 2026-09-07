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

    // 1. Detener grabador si estaba activo para obtener audioBlob
    let audioBlob = null;
    try {
      if (recorderRef.current?.isRecording()) {
        audioBlob = await recorderRef.current.stop();
      }
    } catch (e) {
      console.warn('[CentroAILive] Error deteniendo grabador:', e);
    }

    let finalText = (textFromWebSpeech || lastSpokenTextRef.current || '').trim();

    // 2. Si WebSpeech no dio texto pero se grabó audio en el micrófono, transcribir con Gemini (/api/transcribe)
    if (!finalText && audioBlob && audioBlob.size > 2000) {
      try {
        setSessionState('thinking');
        setUserTranscript('Transcribiendo audio...');
        finalText = (await defaultTranscriptionService.transcribe(audioBlob))?.trim();
      } catch (err) {
        console.warn('[CentroAILive] Error en transcripción remota:', err);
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
      // El estado pasa a 'speaking' exactamente cuando onStart comience la reproducción de audio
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

          // Reiniciar timer de silencio: 2.0s tras dejar de hablar dispara la respuesta automáticamente
          // 2.0s permite pausas naturales de respiración sin cortar abruptamente la frase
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
          console.log('[CentroAILive] WebSpeech info:', e?.error);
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

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 sm:p-6 overflow-hidden"
      >
        {/* Fondo con resplandores cósmicos ambientales ultra-ligeros (radial-gradient puro sin blurs pesados) */}
        <div 
          className="absolute -top-40 -left-40 w-96 h-96 rounded-full pointer-events-none" 
          style={{ background: 'radial-gradient(circle, rgba(245, 158, 11, 0.12) 0%, transparent 70%)' }} 
        />
        <div 
          className="absolute -bottom-40 -right-40 w-96 h-96 rounded-full pointer-events-none" 
          style={{ background: 'radial-gradient(circle, rgba(234, 88, 12, 0.08) 0%, transparent 70%)' }} 
        />
        <div 
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full pointer-events-none" 
          style={{ background: 'radial-gradient(circle, rgba(245, 158, 11, 0.05) 0%, transparent 70%)' }} 
        />

        {/* Ventana Principal */}
        <motion.div
          initial={{ scale: 0.92, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.92, opacity: 0, y: 20 }}
          transition={{ type: 'spring', damping: 25, stiffness: 280 }}
          className="relative w-full max-w-2xl h-[92vh] max-h-[780px] flex flex-col justify-between rounded-3xl border border-white/15 bg-gradient-to-b from-slate-900/95 via-slate-950/98 to-black shadow-2xl overflow-hidden p-4 sm:p-8"
        >
          {/* Header Superior */}
          <div className="flex items-center justify-between w-full border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="relative flex items-center justify-center w-10 h-10 rounded-2xl bg-gradient-to-tr from-accent-500 via-amber-400 to-orange-500 p-0.5 shadow-lg shadow-accent-500/20">
                <div className="w-full h-full rounded-[14px] bg-slate-950 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-accent-400" />
                </div>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold bg-gradient-to-r from-white via-amber-100 to-accent-400 bg-clip-text text-transparent tracking-wide">CentroAI</h3>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-red-500/20 text-red-400 border border-red-500/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                    LIVE
                  </span>
                </div>
                <p className="text-xs text-slate-400">Conversación por voz 100% natural</p>
              </div>
            </div>

            {/* Botón Finalizar LIVE (compacto en mobile, completo en desktop) */}
            <button
              type="button"
              onClick={() => {
                stopAllAudio();
                onClose();
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-white/10 hover:bg-rose-500/20 text-slate-200 hover:text-rose-300 border border-white/10 hover:border-rose-500/30 text-xs sm:text-sm font-semibold transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-xs shrink-0"
              title="Finalizar sesión en vivo"
            >
              <X className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400 shrink-0" />
              <span className="hidden sm:inline">Finalizar LIVE</span>
              <span className="sm:hidden">Salir</span>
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
                    <p className="text-xs font-semibold uppercase tracking-wider text-rose-400 flex items-center justify-center gap-1.5">
                      <MicOff className="w-3.5 h-3.5 text-rose-400" />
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
                      Te escucho • Tocá para enviar
                    </p>
                    <p className="text-sm sm:text-base font-medium text-slate-200 line-clamp-2">
                      {userTranscript || 'Hablá o tocá el orbe para enviar'}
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
                    <p className="text-xs font-semibold uppercase tracking-wider text-accent-400 flex items-center justify-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 animate-spin text-accent-400" />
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
                    <p className="text-xs font-semibold uppercase tracking-wider text-accent-400 flex items-center justify-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 animate-bounce text-accent-400" />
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
                      <Sparkles className="w-3.5 h-3.5 text-accent-400" />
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
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
