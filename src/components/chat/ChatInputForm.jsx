import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mic, ArrowUp, Square, AudioLines } from 'lucide-react';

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
  placeholder = '',
  onSubmit,
  onCancelResponse,
  onCancelVoice,
  onToggleVoice,
  onOpenLive,
}) {
  const hasText = Boolean(input && input.trim().length > 0);

  const handleFormSubmit = (e) => {
    if (e) e.preventDefault();
    inputRef?.current?.blur();
    onSubmit();
  };

  const handleOpenLive = () => {
    inputRef?.current?.blur();
    onOpenLive?.();
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className="p-3 sm:p-4 bg-white dark:bg-zinc-950 border-t border-zinc-200/70 dark:border-zinc-800 flex items-center gap-1 sm:gap-1.5 shrink-0 pb-[max(env(safe-area-inset-bottom,0px),0.75rem)]"
    >
      <input
        ref={inputRef}
        type="text"
        aria-label="Mensaje para CentroAI"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            if (isListening) {
              e.preventDefault();
              onCancelVoice();
            } else {
              inputRef?.current?.blur();
            }
          }
        }}
        placeholder={
          isListening
            ? 'Escuchando tu voz...'
            : isVoiceProcessing
            ? 'Procesando tu voz...'
            : isLoading
            ? 'Escribiendo…'
            : (placeholder || 'Mensaje…')
        }
        disabled={isLoading || isVoiceProcessing}
        className={`chat-input flex-1 min-w-0 bg-[#f5f5f7] dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 rounded-full px-4 text-base h-11 outline-none border border-zinc-200/80 dark:border-zinc-800 focus:border-zinc-400 dark:focus:border-zinc-500 disabled:opacity-50 transition-colors touch-manipulation ${
          isListening ? 'border-rose-400/50' : ''
        }`}
      />

      {/* Botón para Cancelar la grabación de voz sin procesar ni enviar nada */}
      {isListening && (
        <button
          type="button"
          onClick={onCancelVoice}
          title="Cancelar y descartar audio"
          aria-label="Cancelar y descartar audio"
          className="w-[38px] h-[38px] sm:w-10 sm:h-10 rounded-full transition-all flex items-center justify-center shrink-0 select-none cursor-pointer active:scale-95 text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 dark:hover:bg-rose-950/30 border border-zinc-200/80 dark:border-zinc-800 touch-manipulation"
        >
          <X className="w-4 h-4 text-rose-500 dark:text-rose-400" />
        </button>
      )}

      {/* Dictado de mensaje */}
      <button
        type="button"
        onClick={onToggleVoice}
        disabled={isLoading || isVoiceProcessing}
        title={isListening ? 'Tocá para enviar lo grabado' : 'Hablar por micrófono'}
        aria-label={isListening ? 'Tocá para enviar lo grabado' : 'Hablar por micrófono'}
        className={`relative w-[38px] h-[38px] sm:w-10 sm:h-10 rounded-full transition-all flex items-center justify-center shrink-0 select-none cursor-pointer active:scale-95 touch-manipulation ${
          isListening
            ? 'bg-rose-500 text-white shadow-rose-500/30 ring-2 ring-rose-400/50 motion-safe:animate-pulse'
            : 'text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
        } disabled:opacity-40`}
      >
        <Mic className="w-4 h-4" />
      </button>


      {/* Botón de Acción a la derecha del todo:
          1. Si está respondiendo (isLoading): Detener respuesta
          2. Si hay texto escrito o escuchando: Botón Enviar
          3. Si no hay texto: Conversación por voz */}
      <div className="relative flex items-center justify-center shrink-0">
        <AnimatePresence mode="wait" initial={false}>
          {isLoading ? (
            <motion.button
              key="btn-stop"
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              transition={{ duration: 0.15 }}
              type="button"
              onClick={onCancelResponse}
              className="w-[38px] h-[38px] sm:w-10 sm:h-10 rounded-full transition-colors flex items-center justify-center shrink-0 bg-zinc-900 hover:bg-rose-600 text-white dark:bg-zinc-800 dark:hover:bg-rose-600  active:scale-95 cursor-pointer touch-manipulation"
              title="Detener respuesta"
              aria-label="Detener respuesta"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </motion.button>
          ) : (hasText || isListening) ? (
            <motion.button
              key="btn-send"
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              transition={{ duration: 0.15 }}
              type="submit"
              disabled={(!hasText && !isListening) || isVoiceProcessing}
              className={`w-[38px] h-[38px] sm:w-10 sm:h-10 rounded-full transition-all flex items-center justify-center shrink-0 active:scale-95 cursor-pointer touch-manipulation ${
                isListening
                  ? 'bg-rose-500 hover:bg-rose-600 text-white ring-2 ring-rose-400/50 shadow-rose-500/30'
                  : 'bg-zinc-900 hover:bg-zinc-700 text-white dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300'
              }`}
              title={isListening ? 'Enviar lo grabado' : 'Enviar mensaje'}
              aria-label={isListening ? 'Enviar lo grabado' : 'Enviar mensaje'}
            >
              <ArrowUp className="w-5 h-5" />
            </motion.button>
          ) : onOpenLive ? (
            <motion.button
              key="btn-live"
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              transition={{ duration: 0.15 }}
              type="button"
              onClick={handleOpenLive}
              className="w-[38px] h-[38px] sm:w-10 sm:h-10 rounded-full bg-zinc-900 hover:bg-zinc-700 text-white dark:bg-zinc-100 dark:text-zinc-900 shrink-0 cursor-pointer active:scale-95 flex items-center justify-center touch-manipulation transition-colors"
              title="Conversar por voz"
              aria-label="Modo conversación en vivo"
            >
              <AudioLines aria-hidden="true" className="h-[18px] w-[18px]" />
            </motion.button>
          ) : (
            <button
              key="btn-disabled"
              type="submit"
              disabled
              className="w-[38px] h-[38px] sm:w-10 sm:h-10 rounded-full transition-all shadow-sm flex items-center justify-center shrink-0 bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500 opacity-40 cursor-not-allowed touch-manipulation"
              title="Escribí o dictá para enviar"
              aria-label="Enviar mensaje"
            >
              <ArrowUp className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
            </button>
          )}
        </AnimatePresence>
      </div>
    </form>
  );
}
