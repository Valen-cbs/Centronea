import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mic, Send, Square } from 'lucide-react';

/**
 * ChatInputForm - Barra de Entrada y Controles de CentroAI (SRP).
 * Encapsula exclusivamente el formulario de entrada, validaciones de teclado y botones contextuales.
 */
export default function ChatInputForm({
  input,
  setInput,
  inputRef,
  isLoading,
  isListening,
  isVoiceProcessing,
  isVoiceSupported,
  showLiveLabel,
  placeholder,
  onSubmit,
  onCancelResponse,
  onCancelVoice,
  onToggleVoice,
  onOpenLive,
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="p-2 sm:p-2.5 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 sm:gap-2 shrink-0 pb-[max(env(safe-area-inset-bottom,0px),0.5rem)]"
    >
      <input
        ref={inputRef}
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && isListening) {
            e.preventDefault();
            onCancelVoice();
          }
        }}
        placeholder={
          isListening
            ? 'Escuchando tu voz...'
            : isVoiceProcessing
            ? 'Procesando tu voz...'
            : isLoading
            ? 'CentroAI respondiendo...'
            : (placeholder || 'Escribí tu consulta...')
        }
        disabled={isLoading || isVoiceProcessing}
        className={`flex-1 bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 rounded-xl px-3 sm:px-3.5 py-2 text-xs sm:text-sm outline-none focus:outline-none focus:ring-0 border border-transparent focus:border-slate-300 dark:focus:border-slate-700 disabled:opacity-50 transition ${
          isListening ? 'border-rose-400/50 bg-rose-50/20 dark:bg-rose-950/20' : ''
        }`}
      />

      {/* Botón para Cancelar la grabación de voz sin procesar ni enviar nada */}
      {isListening && (
        <button
          type="button"
          onClick={onCancelVoice}
          title="Cancelar y descartar audio"
          aria-label="Cancelar y descartar audio"
          className="p-2 sm:p-2.5 rounded-xl transition-all flex items-center justify-center shrink-0 select-none cursor-pointer active:scale-95 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 dark:hover:bg-rose-950/30 border border-slate-200/80 dark:border-slate-800"
        >
          <X className="w-4 h-4 text-rose-500 dark:text-rose-400" />
        </button>
      )}

      {/* Botón de Micrófono (A la derecha del input, a la izquierda de enviar/live, tal cual ChatGPT) */}
      {isVoiceSupported && (
        <button
          type="button"
          onClick={onToggleVoice}
          disabled={isLoading || isVoiceProcessing}
          title={isListening ? 'Tocá para enviar lo grabado' : 'Hablar por micrófono'}
          aria-label={isListening ? 'Tocá para enviar lo grabado' : 'Hablar por micrófono'}
          className={`relative p-2 sm:p-2.5 rounded-xl transition-all flex items-center justify-center shrink-0 select-none cursor-pointer active:scale-95 ${
            isListening
              ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30 ring-2 ring-rose-400/50 animate-pulse'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          } disabled:opacity-40`}
        >
          <Mic className="w-4 h-4" />
        </button>
      )}

      {/* Botón de Acción a la derecha del todo:
          1. Si está respondiendo (isLoading): Detener respuesta
          2. Si hay texto escrito o escuchando: Botón Enviar
          3. Si no hay texto: Botón rojo con el punto brillando (sin texto LIVE) */}
      {isLoading ? (
        <button
          type="button"
          onClick={onCancelResponse}
          className="p-2 sm:p-2.5 rounded-xl transition-all shadow-md flex items-center justify-center shrink-0 bg-slate-900 hover:bg-rose-600 text-white dark:bg-slate-800 dark:hover:bg-rose-600 ring-2 ring-rose-500/50 active:scale-95 cursor-pointer"
          title="Detener respuesta"
          aria-label="Detener respuesta"
        >
          <Square className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
        </button>
      ) : (input?.trim() || isListening) ? (
        <button
          type="submit"
          disabled={(!input?.trim() && !isListening) || isVoiceProcessing}
          className={`p-2 sm:p-2.5 rounded-xl transition-all shadow-md flex items-center justify-center shrink-0 active:scale-95 cursor-pointer ${
            isListening
              ? 'bg-rose-500 hover:bg-rose-600 text-white ring-2 ring-rose-400/50 shadow-rose-500/30'
              : 'bg-accent-500 hover:bg-accent-600 text-white shadow-sm shadow-accent-500/25'
          }`}
          title={isListening ? 'Enviar lo grabado' : 'Enviar mensaje'}
          aria-label={isListening ? 'Enviar lo grabado' : 'Enviar mensaje'}
        >
          <Send className="w-4 h-4" />
        </button>
      ) : onOpenLive ? (
        <motion.button
          layout
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          type="button"
          onClick={onOpenLive}
          className="h-8 sm:h-9 min-w-[32px] sm:min-w-[36px] px-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 hover:border-red-500/50 text-red-500 dark:text-red-400 shrink-0 cursor-pointer active:scale-95 flex items-center justify-center overflow-hidden"
          title="Abrir CentroAI LIVE (Modo conversación por voz)"
          aria-label="Modo conversación en vivo"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
          </span>
          <AnimatePresence>
            {showLiveLabel && (
              <motion.span
                initial={{ opacity: 0, maxWidth: 0, marginLeft: 0 }}
                animate={{ opacity: 1, maxWidth: 50, marginLeft: 6 }}
                exit={{ opacity: 0, maxWidth: 0, marginLeft: 0 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="text-[11px] sm:text-xs font-bold tracking-wider uppercase overflow-hidden whitespace-nowrap block"
              >
                LIVE
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      ) : (
        <button
          type="submit"
          disabled
          className="p-2 sm:p-2.5 rounded-xl transition-all shadow-sm flex items-center justify-center shrink-0 bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 opacity-40 cursor-not-allowed"
          title="Escribí o dictá para enviar"
          aria-label="Enviar mensaje"
        >
          <Send className="w-4 h-4" />
        </button>
      )}
    </form>
  );
}
