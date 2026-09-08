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
  Bot 
} from 'lucide-react';
import NeuralVoiceOrb from './NeuralVoiceOrb.jsx';
import { useLiveSession } from '../hooks/useLiveSession.js';
import { useScrollIsolation } from '../hooks/useScrollIsolation.js';

/**
 * CentroAILiveModal - Modal de Voz Pura Manos Libres CentroAI LIVE (SRP View).
 * Responsabilidad Única: Presentación visual futurista de la sesión LIVE,
 * inspirada en interfaces VisionOS / Siri / ChatGPT Voice, con controles de cabecera
 * y lienzo central enfocado en el orbe neuronal sin botones redundantes al pie.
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-0 sm:p-6 overflow-hidden overscroll-contain"
        >
          {/* Fondo con resplandores cósmicos ambientales ultra-ligeros */}
          <div 
            className="absolute -top-40 -left-40 w-96 h-96 rounded-full pointer-events-none" 
            style={{ background: 'radial-gradient(circle, rgba(245, 158, 11, 0.15) 0%, transparent 70%)' }} 
          />
          <div 
            className="absolute -bottom-40 -right-40 w-96 h-96 rounded-full pointer-events-none" 
            style={{ background: 'radial-gradient(circle, rgba(234, 88, 12, 0.12) 0%, transparent 70%)' }} 
          />
          <div 
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[550px] rounded-full pointer-events-none" 
            style={{ background: 'radial-gradient(circle, rgba(245, 158, 11, 0.06) 0%, transparent 70%)' }} 
          />

          {/* Ventana Principal Inmersiva: Fullscreen en mobile, HUD flotante VisionOS en desktop */}
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 15 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 15 }}
            transition={{ type: 'spring', damping: 26, stiffness: 280 }}
            className="relative w-full h-full h-[100dvh] max-h-[100dvh] sm:w-full sm:max-w-xl lg:max-w-2xl sm:h-[min(720px,calc(100dvh-3rem))] sm:max-h-[min(720px,calc(100dvh-3rem))] flex flex-col justify-between rounded-none sm:rounded-[2.5rem] border-0 sm:border border-white/15 bg-gradient-to-b from-slate-900/95 via-slate-950/98 to-black shadow-2xl overflow-hidden p-5 sm:p-8 pt-[max(env(safe-area-inset-top,0px),1.25rem)] pb-[max(env(safe-area-inset-bottom,0px),1.25rem)]"
          >
            {/* Header Superior VisionOS: Branding, Estado Dinámico y Acciones Atómicas */}
            <div className="flex items-center justify-between w-full border-b border-white/10 pb-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative flex items-center justify-center w-10 h-10 rounded-2xl bg-gradient-to-tr from-accent-500 via-amber-400 to-orange-500 p-0.5 shadow-lg shadow-accent-500/20 shrink-0">
                  <div className="w-full h-full rounded-[14px] bg-slate-950 flex items-center justify-center">
                    <Bot className="w-5 h-5 text-accent-400" />
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold bg-gradient-to-r from-white via-amber-100 to-accent-400 bg-clip-text text-transparent tracking-wide">
                      CentroAI
                    </h3>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border transition-colors ${
                      isMuted
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                        : sessionState === 'speaking'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        : sessionState === 'thinking'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/30'
                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        isMuted
                          ? 'bg-rose-400'
                          : sessionState === 'speaking'
                          ? 'bg-amber-400 animate-pulse'
                          : sessionState === 'thinking'
                          ? 'bg-sky-400 animate-spin'
                          : 'bg-emerald-400 animate-ping'
                      }`} />
                      {isMuted ? 'Silenciado' : sessionState === 'speaking' ? 'Hablando' : sessionState === 'thinking' ? 'Pensando' : 'En Vivo'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate">Voz continua en tiempo real</p>
                </div>
              </div>

              {/* Acciones de Cabecera Accesibles (Silenciar / Cerrar) */}
              <div className="flex items-center gap-2 shrink-0">
                {/* Botón Silenciar / Activar Micrófono */}
                <button
                  type="button"
                  onClick={toggleMute}
                  className={`p-2.5 rounded-full border transition-all active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center min-w-[40px] min-h-[40px] ${
                    isMuted
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                      : 'bg-white/10 text-slate-300 border-white/10 hover:bg-white/15 hover:text-white'
                  }`}
                  title={isMuted ? 'Activar micrófono' : 'Silenciar micrófono'}
                  aria-label={isMuted ? 'Activar micrófono' : 'Silenciar micrófono'}
                >
                  {isMuted ? <MicOff className="w-4 h-4 text-amber-400" /> : <Mic className="w-4 h-4 text-slate-300" />}
                </button>

                {/* Botón Cerrar */}
                <button
                  type="button"
                  onClick={handleClose}
                  className="p-2.5 rounded-full bg-white/10 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-white/10 hover:border-rose-500/30 transition-all active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center min-w-[40px] min-h-[40px]"
                  title="Cerrar sesión en vivo"
                  aria-label="Cerrar sesión en vivo"
                >
                  <X className="w-4 h-4 text-slate-300" />
                </button>
              </div>
            </div>

            {/* Área Central: Orbe Neuronal y Subtítulos Dinámicos */}
            <div className="flex-1 flex flex-col items-center justify-center py-4 relative my-auto">
              <NeuralVoiceOrb
                state={isMuted ? 'muted' : sessionState}
                volume={liveVolume}
                onClick={handleOrbClick}
                size={230}
              />

              {/* Subtítulos Dinámicos en Tiempo Real con Tipografía Fluida */}
              <div className="w-full max-w-lg mt-3 min-h-[90px] flex flex-col items-center justify-center text-center px-4">
                <AnimatePresence mode="wait">
                  {isMuted ? (
                    <motion.div
                      key="muted-sub"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 max-w-sm space-y-1"
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-rose-400 flex items-center justify-center gap-1.5">
                        <MicOff className="w-3.5 h-3.5 text-rose-400" />
                        Micrófono en pausa
                      </p>
                      <p className="text-xs sm:text-sm text-slate-300">
                        Tocá el orbe o el botón superior para reactivar.
                      </p>
                    </motion.div>
                  ) : sessionState === 'listening' ? (
                    <motion.div
                      key="listening-sub"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="space-y-1.5"
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center justify-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
                        {userTranscript ? 'Escuchándote' : 'Listo para escucharte'}
                      </p>
                      <p className="text-base sm:text-lg font-medium text-slate-100 line-clamp-3">
                        {userTranscript || 'Hacé tu consulta sobre autos, precios o financiación'}
                      </p>
                    </motion.div>
                  ) : sessionState === 'thinking' ? (
                    <motion.div
                      key="thinking-sub"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="space-y-1.5"
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-accent-400 flex items-center justify-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 animate-spin text-accent-400" />
                        Consultando catálogo
                      </p>
                      <p className="text-base sm:text-lg font-medium text-slate-200 italic line-clamp-2">
                        "{userTranscript}"
                      </p>
                    </motion.div>
                  ) : sessionState === 'speaking' ? (
                    <motion.div
                      key="speaking-sub"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="space-y-1.5"
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-accent-400 flex items-center justify-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5 animate-pulse text-accent-400" />
                        CentroAI respondiendo
                      </p>
                      <p className="text-base sm:text-lg font-medium text-slate-100 line-clamp-3 leading-relaxed">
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
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center justify-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-accent-400" />
                        En espera
                      </p>
                      <p className="text-sm font-medium text-slate-300">
                        Tocá el orbe para comenzar a hablar
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Pie de Pantalla Minimalista: Micro-interacción limpia sin barras pesadas */}
            <div className="w-full flex items-center justify-center pt-2 pb-1 shrink-0">
              {sessionState === 'speaking' ? (
                <motion.button
                  type="button"
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.9, opacity: 0 }}
                  onClick={handleOrbClick}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-amber-500/20 text-amber-200 border border-white/15 text-xs font-medium backdrop-blur-md transition-all active:scale-95 cursor-pointer touch-manipulation shadow-lg"
                >
                  <Square className="w-3 h-3 fill-current text-amber-400" />
                  <span>Tocá el orbe para interrumpir</span>
                </motion.button>
              ) : isMuted ? (
                <motion.button
                  type="button"
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.9, opacity: 0 }}
                  onClick={toggleMute}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-semibold backdrop-blur-md transition-all active:scale-95 cursor-pointer touch-manipulation shadow-lg"
                >
                  <Mic className="w-3.5 h-3.5 text-amber-400" />
                  <span>Reactivar micrófono</span>
                </motion.button>
              ) : (
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-[11px] sm:text-xs text-slate-400 select-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Hablá con libertad • Tocá el orbe para responder</span>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
