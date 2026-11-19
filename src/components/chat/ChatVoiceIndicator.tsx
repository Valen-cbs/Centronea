import { motion, AnimatePresence } from 'framer-motion';
import { LoaderCircle, AlertCircle, X } from 'lucide-react';

/**
 * ChatVoiceIndicator - Indicador de Estado de Voz (SRP).
 * Muestra el estado del ecualizador durante la escucha, la animación de procesamiento o avisos de micrófono bloqueado.
 */
export default function ChatVoiceIndicator({
  isListening,
  isVoiceProcessing,
  voiceError,
  isVoiceErrorDismissed,
  onDismissVoiceError,
  onCancelVoice,
}: { isListening: boolean; isVoiceProcessing: boolean; voiceError?: string; isVoiceErrorDismissed: boolean; onDismissVoiceError: () => void; onCancelVoice: () => void }) {
  return (
    <AnimatePresence>
      {isListening && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="px-4 py-2 bg-rose-500/10 dark:bg-rose-500/15 border-t border-rose-500/20 flex flex-wrap gap-2 items-center justify-between text-xs text-rose-600 dark:text-rose-400 overflow-hidden"
        >
          <div className="flex items-center gap-2 font-medium">
            <span className="relative flex h-2.5 w-2.5">
              <span className="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500" />
            </span>
            <span className="font-semibold">Escuchando...</span>
            {/* Barras animadas de ecualizador de voz */}
            <div className="flex items-end gap-0.5 h-3.5 ml-1">
              {[0.4, 0.9, 0.5, 1, 0.6].map((h, i) => (
                <motion.span
                  key={i}
                  animate={{ height: ['20%', '100%', '30%'] }}
                  transition={{
                    repeat: Infinity,
                    duration: 0.5 + i * 0.1,
                    ease: 'easeInOut',
                    repeatType: 'reverse',
                  }}
                  className="w-0.5 bg-rose-500 rounded-full"
                  style={{ height: `${h * 100}%` }}
                />
              ))}
            </div>
          </div>
          <span className="text-[11px] text-rose-500/90 dark:text-rose-300 font-medium">
            Hablá y tocá para enviar
          </span>
        </motion.div>
      )}

      {isVoiceProcessing && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="px-4 py-2 bg-zinc-50 dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 overflow-hidden font-medium"
        >
          <LoaderCircle className="w-3.5 h-3.5 text-zinc-500 motion-safe:animate-spin shrink-0" />
          <span className="flex-1 font-semibold">Procesando audio...</span>
          <button
            type="button"
            onClick={onCancelVoice}
            className="text-zinc-400 hover:text-rose-500 min-w-[38px] min-h-[38px] flex items-center justify-center touch-manipulation p-1 rounded-full transition shrink-0 cursor-pointer"
            title="Cancelar transcripción"
            aria-label="Cancelar transcripción"
          >
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}

      {voiceError && !isVoiceErrorDismissed && !isListening && !isVoiceProcessing && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="p-3 bg-amber-500/10 dark:bg-amber-500/15 border-t border-amber-500/30 text-xs overflow-hidden"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-0.5">
              <p className="font-bold text-zinc-900 dark:text-white">
                Micrófono bloqueado
              </p>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-300">
                Permití el acceso al micrófono en el ícono del candado arriba para hablar.
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissVoiceError}
              className="text-zinc-400 hover:text-zinc-600 dark:hover:text-white min-w-[38px] min-h-[38px] flex items-center justify-center touch-manipulation p-1 rounded-full transition shrink-0 cursor-pointer"
              title="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
