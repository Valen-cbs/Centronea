import type { FormEvent, RefObject } from 'react';
import { useId } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mic, ArrowUp, Square } from 'lucide-react';

/**
 * ChatInputForm - Barra de Entrada y Controles de CentroAI (SRP).
 * Encapsula exclusivamente el formulario de entrada, validaciones de teclado y botones contextuales.
 */
export default function ChatInputForm({
  input,
  inputError,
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
}: {
  input: string; inputError?: string; setInput: (value: string) => void; inputRef: RefObject<HTMLInputElement | null>;
  isLoading: boolean; isListening: boolean; isVoiceProcessing: boolean; placeholder?: string;
  onSubmit: () => void; onCancelResponse: () => void; onCancelVoice: () => void; onToggleVoice: () => void;
}) {
  const hasText = Boolean(input && input.trim().length > 0);
  const errorId = useId();

  const handleFormSubmit = (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (inputError && !isListening) {
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    inputRef?.current?.blur();
    onSubmit();
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className="shrink-0 bg-white px-3 pt-2 pb-[max(env(safe-area-inset-bottom,0px),0.75rem)] dark:bg-zinc-950 sm:px-4 sm:pb-4"
    >
      <div className="flex items-center gap-1 rounded-[1.125rem] border border-zinc-200 bg-zinc-50 p-1.5 shadow-sm transition-colors focus-within:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:focus-within:border-zinc-600 sm:gap-1.5">
        <input
          ref={inputRef}
          type="text"
          aria-label="Mensaje para CentroAI"
          aria-describedby={inputError ? errorId : undefined}
          aria-invalid={Boolean(inputError) || undefined}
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
              : (placeholder || 'Mensaje…')
          }
          disabled={isLoading || isVoiceProcessing}
          className="chat-input h-10 min-w-0 flex-1 bg-transparent pl-2 text-base text-zinc-900 outline-none placeholder:text-zinc-500 disabled:opacity-60 dark:text-zinc-100"
        />

        {/* Botón para Cancelar la grabación de voz sin procesar ni enviar nada */}
        {isListening && (
          <button
            type="button"
            onClick={onCancelVoice}
            title="Cancelar y descartar audio"
            aria-label="Cancelar y descartar audio"
            className="w-[38px] h-[38px] sm:w-10 sm:h-10 rounded-full transition-all flex items-center justify-center shrink-0 select-none cursor-pointer active:scale-95 text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 dark:hover:bg-rose-950/30 touch-manipulation"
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
            3. Si no hay texto: Enviar deshabilitado */}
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
      </div>
      {inputError && <p id={errorId} role="alert" className="px-2 pt-2 text-xs text-rose-700 dark:text-rose-300">{inputError}</p>}
    </form>
  );
}
