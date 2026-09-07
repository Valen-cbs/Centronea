import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Mic, Sparkles, AlertCircle, X } from 'lucide-react';
import { useVoiceInput } from '../hooks/useVoiceInput.js';

/**
 * VoiceChatInput - Componente reutilizable desacoplado de entrada de chat con voz (SOLID: SRP / OCP).
 * 
 * Centraliza la interacción con el micrófono, animaciones de escucha,
 * manejo de estados en vivo y envío por teclado o dictado.
 * 
 * Cumple con Open/Closed: extensible mediante props de callbacks y estilo,
 * sin duplicar la lógica de captura de audio ni eventos del navegador.
 */
export default function VoiceChatInput({
  value = '',
  onChange,
  onSend,
  isLoading = false,
  placeholder = 'Escribí un mensaje o hablá por micrófono...',
  listeningPlaceholder = 'Escuchando... hablá y tocá la flechita para enviar',
  processingPlaceholder = 'Transcribiendo tu voz...',
  disabled = false,
  className = '',
}) {
  const [isVoiceErrorDismissed, setIsVoiceErrorDismissed] = useState(false);
  const internalInputRef = useRef(null);

  const {
    isListening,
    isProcessing: isVoiceProcessing,
    isSupported: isVoiceSupported,
    errorMessage: voiceError,
    setErrorMessage: setVoiceError,
    startListening,
    stopListening,
  } = useVoiceInput({
    onTranscript: (spokenText, autoSend = false) => {
      const clean = (spokenText || '').trim();
      if (!clean) return;
      onChange?.(clean);
      if (autoSend) {
        onSend?.(clean);
      }
    },
    onStop: () => {
      internalInputRef.current?.focus();
    },
  });

  useEffect(() => {
    if (voiceError) {
      setIsVoiceErrorDismissed(false);
    }
  }, [voiceError]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isListening) {
      // Detiene la grabación y activa autoSend
      stopListening(true);
      return;
    }
    const text = value.trim();
    if (text && !isLoading && !isVoiceProcessing) {
      onSend?.(text);
    }
  };

  const handleMicClick = () => {
    setIsVoiceErrorDismissed(false);
    if (isListening) {
      stopListening(true);
    } else {
      startListening(value);
    }
  };

  return (
    <div className={`relative flex flex-col ${className}`}>
      {/* Banner de Estado de Escucha */}
      <AnimatePresence>
        {isListening && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="px-4 py-2 bg-rose-500/10 dark:bg-rose-500/15 border-t border-rose-500/20 flex items-center justify-between text-xs text-rose-600 dark:text-rose-400 font-medium overflow-hidden"
          >
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
              </span>
              <span>Grabando tu consulta...</span>
            </div>
            <span className="text-[10px] text-rose-500/80 font-medium">Tocá la flechita para enviar</span>
          </motion.div>
        )}

        {/* Banner de Transcripción con IA */}
        {isVoiceProcessing && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="px-4 py-2 bg-sky-500/10 dark:bg-sky-500/15 border-t border-sky-500/20 flex items-center gap-2 text-xs text-sky-600 dark:text-sky-400 overflow-hidden font-medium"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-500 animate-spin" />
            <span className="font-semibold">Transcribiendo audio con CentroAI...</span>
          </motion.div>
        )}

        {/* Banner de Error de Micrófono */}
        {voiceError && !isVoiceErrorDismissed && !isListening && !isVoiceProcessing && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="px-4 py-2 bg-amber-500/10 border-t border-amber-500/20 flex items-center justify-between text-xs text-amber-700 dark:text-amber-400 overflow-hidden"
          >
            <div className="flex items-center gap-2 min-w-0 pr-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
              <span className="truncate">{voiceError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsVoiceErrorDismissed(true);
                setVoiceError('');
              }}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-md transition shrink-0"
              title="Cerrar aviso"
            >
              <X className="w-3 h-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Formulario de Entrada */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 sm:p-3 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 sm:gap-2"
      >
        {/* Botón de Micrófono */}
        {isVoiceSupported && (
          <button
            type="button"
            onClick={handleMicClick}
            disabled={disabled || isLoading || isVoiceProcessing}
            title={isListening ? 'Cancelar dictado' : 'Hablar por micrófono'}
            aria-label={isListening ? 'Cancelar dictado' : 'Hablar por micrófono'}
            className={`relative p-2.5 rounded-xl transition-all flex items-center justify-center shrink-0 select-none ${
              isListening
                ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/40 ring-4 ring-rose-500/20 scale-105'
                : 'text-slate-500 hover:text-sky-500 hover:bg-sky-500/10 dark:text-slate-400 dark:hover:text-sky-400 dark:hover:bg-slate-800'
            } disabled:opacity-40`}
          >
            {isListening ? (
              <motion.div
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ repeat: Infinity, duration: 1.2 }}
              >
                <Mic className="w-4 h-4 text-white" />
              </motion.div>
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>
        )}

        <input
          ref={internalInputRef}
          type="text"
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={
            isListening
              ? listeningPlaceholder
              : isVoiceProcessing
              ? processingPlaceholder
              : placeholder
          }
          disabled={disabled || isLoading || isVoiceProcessing}
          className={`flex-1 bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 rounded-xl px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 border border-transparent disabled:opacity-50 transition ${
            isListening ? 'border-rose-400/40 bg-rose-50/20 dark:bg-rose-950/20' : ''
          }`}
        />

        <button
          type="submit"
          disabled={disabled || (!value?.trim() && !isListening) || isLoading || isVoiceProcessing}
          className={`p-2.5 rounded-xl transition-all shadow-md flex items-center justify-center shrink-0 ${
            isListening
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white ring-2 ring-emerald-400/40 shadow-emerald-600/30 animate-pulse'
              : 'bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white disabled:opacity-40 shadow-sky-600/20'
          }`}
          aria-label={isListening ? 'Terminar y enviar mensaje de voz' : 'Enviar mensaje'}
          title={isListening ? 'Terminar y enviar mensaje de voz' : 'Enviar mensaje'}
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
