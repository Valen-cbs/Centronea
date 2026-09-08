import React, { useRef } from 'react';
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
import { useLiveSession } from '../hooks/useLiveSession.js';
import { useScrollIsolation } from '../hooks/useScrollIsolation.js';

/**
 * CentroAILiveModal - Modal de Voz Pura Manos Libres CentroAI LIVE (SRP View).
 * Responsabilidad Única: Presentación visual futurista de la sesión LIVE,
 * delegando la lógica de audio y sincronización a useLiveSession.
 */
export default function CentroAILiveModal({
  isOpen,
  onClose,
  initialMessages = [],
}) {
  const modalRef = useRef(null);

  // Aislamiento estricto de scroll: previene que el catálogo de fondo se scrollee al interactuar con LIVE
  useScrollIsolation({
    containerRef: modalRef,
    isActive: isOpen,
    isExpanded: true,
  });

  const {
    sessionState,
    isMuted,
    liveVolume,
    userTranscript,
    agentTranscript,
    handleOrbClick,
    toggleMute,
    handleFinishUserTurn,
    stopAllAudio,
  } = useLiveSession({ isOpen, initialMessages });

  const handleClose = () => {
    stopAllAudio();
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={modalRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6 overflow-hidden overscroll-contain pt-[max(env(safe-area-inset-top,0px),0.75rem)] pb-[max(env(safe-area-inset-bottom,0px),0.75rem)]"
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
          className="relative w-full max-w-2xl h-[min(780px,calc(100dvh-1.5rem))] max-h-[min(780px,calc(100dvh-1.5rem))] sm:h-[min(780px,90dvh)] flex flex-col justify-between rounded-2xl sm:rounded-3xl border border-white/15 bg-gradient-to-b from-slate-900/95 via-slate-950/98 to-black shadow-2xl overflow-hidden p-4 sm:p-8"
        >
          {/* Header Superior */}
          <div className="flex items-center justify-between w-full border-b border-white/10 pb-4 shrink-0">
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

            {/* Botón Finalizar LIVE */}
            <button
              type="button"
              onClick={handleClose}
              className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-white/10 hover:bg-rose-500/20 text-slate-200 hover:text-rose-300 border border-white/10 hover:border-rose-500/30 text-xs sm:text-sm font-semibold transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-xs shrink-0 touch-manipulation min-w-[36px] min-h-[36px]"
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

          {/* Barra de Controles Inferior (Pura Interacción Manos Libres - Cero Inputs de Texto) */}
          <div className="w-full border-t border-white/10 pt-4 flex items-center justify-between gap-2">
            {/* Botón Silenciar / Activar Mic */}
            <button
              type="button"
              onClick={toggleMute}
              className={`flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl border text-xs sm:text-sm font-semibold transition-all cursor-pointer touch-manipulation min-h-[40px] ${
                isMuted
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                  : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
              }`}
            >
              {isMuted ? <MicOff className="w-4 h-4 text-amber-400" /> : <Mic className="w-4 h-4 text-emerald-400" />}
              <span>{isMuted ? 'Activar micrófono' : 'Silenciar'}</span>
            </button>

            {/* Botón Central de Acción rápida (Interrumpir o Enviar lo dicho) */}
            {sessionState === 'speaking' ? (
              <motion.button
                type="button"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                onClick={handleOrbClick}
                className="flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 font-semibold text-xs sm:text-sm transition-all shadow-lg shadow-amber-500/10 cursor-pointer touch-manipulation min-h-[40px]"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Interrumpir</span>
              </motion.button>
            ) : sessionState === 'listening' && userTranscript ? (
              <motion.button
                type="button"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                onClick={handleFinishUserTurn}
                className="flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-sky-500/20 text-sky-300 border border-sky-500/40 hover:bg-sky-500/30 font-semibold text-xs sm:text-sm transition-all shadow-lg shadow-sky-500/10 cursor-pointer touch-manipulation min-h-[40px]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Responder ya</span>
              </motion.button>
            ) : null}

            {/* Botón Finalizar Sesión */}
            <button
              type="button"
              onClick={handleClose}
              className="flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/10 transition-all hover:scale-105 active:scale-95 cursor-pointer touch-manipulation min-h-[40px]"
            >
              <span>Salir</span>
            </button>
          </div>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );
}
