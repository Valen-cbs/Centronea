import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Maximize2, 
  Minimize2, 
  Sparkles, 
  RotateCcw, 
  AlertCircle, 
  ArrowDown 
} from 'lucide-react';
import CentroAISittingRobot from '../CentroAISittingRobot.jsx';
const CentroAILiveModal = React.lazy(() => import('../CentroAILiveModal.jsx'));
import MiguelWhatsAppButton from '../MiguelWhatsAppButton.jsx';
import ChatMessageItem from './ChatMessageItem.jsx';
import ChatSuggestionsBar from './ChatSuggestionsBar.jsx';
import ChatVoiceIndicator from './ChatVoiceIndicator.jsx';
import ChatInputForm from './ChatInputForm.jsx';
import { useLocation } from 'react-router-dom';
import { useChatAgent } from '../../hooks/useChatAgent.js';
import { useVoiceInput } from '../../hooks/useVoiceInput.js';
import { useScrollIsolation } from '../../hooks/useScrollIsolation.js';
import { resolveActiveCar } from '../../lib/activeCarContext.js';

export default function ChatWindow({ isOpen, onClose }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isLiveOpen, setIsLiveOpen] = useState(false);

  const location = useLocation();
  const activeCar = resolveActiveCar(location?.pathname, location?.state);

  useEffect(() => {
    if (!isOpen) {
      setIsExpanded(false);
    }
  }, [isOpen]);

  const {
    messages,
    input,
    setInput,
    isLoading,
    errorFallback,
    messagesContainerRef,
    messagesEndRef,
    inputRef,
    showScrollBottom,
    scrollToBottom,
    handleScroll,
    handleUserWheelOrTouch,
    handleSendMessage,
    regenerateLastResponse,
    resetChat,
    cancelResponse
  } = useChatAgent(isOpen, activeCar);

  const chatWindowRef = useRef(null);

  // Aislamiento estricto de scroll: previene solapamiento con catálogo especialmente al agrandar pantalla
  useScrollIsolation({
    containerRef: chatWindowRef,
    scrollableRef: messagesContainerRef,
    isActive: isOpen,
    isExpanded,
  });

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        scrollToBottom(false);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen, scrollToBottom]);

  const [isVoiceErrorDismissed, setIsVoiceErrorDismissed] = useState(false);
  const preVoiceInputRef = useRef('');

  const {
    isListening,
    isProcessing: isVoiceProcessing,
    errorMessage: voiceError,
    setErrorMessage: setVoiceError,
    startListening,
    stopListening,
    cancelListening,
  } = useVoiceInput({
    scrollRef: inputRef,
    onTranscript: (spokenText, autoSend = false) => {
      const clean = (spokenText || '').trim();
      if (!clean) return;
      setInput(clean);
      if (autoSend) {
        handleSendMessage(clean);
      }
    },
    onCancel: (originalText) => {
      setInput(preVoiceInputRef.current ?? originalText ?? '');
    },
    onStop: () => {
      if (isOpen) inputRef.current?.focus({ preventScroll: true });
    },
  });

  // La ventana se conserva montada; ocultarla también debe liberar la voz.
  useEffect(() => {
    if (isOpen) return;
    if (isListening || isVoiceProcessing) cancelListening();
    setIsLiveOpen(false);
  }, [isOpen, isListening, isVoiceProcessing, cancelListening]);

  const handleClose = () => {
    if (isListening || isVoiceProcessing) cancelListening();
    setIsLiveOpen(false);
    onClose();
  };

  const handleStartVoice = () => {
    preVoiceInputRef.current = input;
    startListening(input);
  };

  const handleCancelVoice = () => {
    cancelListening();
    setInput(preVoiceInputRef.current || '');
  };

  useEffect(() => {
    if (voiceError) {
      setIsVoiceErrorDismissed(false);
    }
  }, [voiceError]);

  const lastUserQuery = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  const isWaitingForResponse = isLoading && !messages[messages.length - 1]?.content;

  return (
    <>
      <AnimatePresence>
        {/* Backdrop oscuro suave cuando está agrandado en desktop para enfocar la conversación */}
        {isOpen && isExpanded && (
          <motion.div
            key="chat-expanded-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setIsExpanded(false)}
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs transition-opacity hidden sm:block pointer-events-auto"
            aria-hidden="true"
          />
        )}

        {isOpen && (
          <motion.div
            key="chat-main-window"
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={`fixed z-50 pointer-events-none transition-[width,max-width,inset] duration-200 ease-out ${
              isExpanded
                ? 'inset-0 sm:inset-auto sm:bottom-5 sm:right-5 w-full sm:w-[680px] lg:w-[760px] xl:w-[820px] sm:max-w-[calc(100vw-2.5rem)] flex flex-col justify-end'
                : 'bottom-2 sm:bottom-5 right-2 sm:right-5 left-2 sm:left-auto w-auto sm:w-[420px]'
            }`}
          >
            {/* Robot sentado interactivo que se asoma y vive sobre el marco superior */}
            <AnimatePresence>
              {!isExpanded && (
                <motion.div
                  key="sitting-robot-ledge"
                  initial={{ opacity: 0, y: 16, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{
                    opacity: 0,
                    y: 12,
                    scale: 0.92,
                    transition: {
                      duration: 0.16,
                      ease: 'easeOut',
                    },
                  }}
                  transition={{
                    duration: 0.2,
                    ease: 'easeOut',
                  }}
                  className="absolute -top-[76px] sm:-top-[88px] left-6 sm:left-8 z-30 pointer-events-auto"
                >
                  <CentroAISittingRobot
                    isOpen={isOpen}
                    isThinking={isWaitingForResponse || isVoiceProcessing}
                    isSpeaking={isLoading && !isWaitingForResponse}
                    isListening={isListening}
                    lastQuery={lastUserQuery}
                    isTyping={Boolean(input && input.trim().length > 0)}
                    activeCar={activeCar}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Ventana de Chat con esquinas redondeadas y scroll contenido */}
            <div
              ref={chatWindowRef}
              className={`relative w-full bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden overscroll-contain pointer-events-auto transition-[height,max-height,border-radius] duration-200 ease-out ${
                isExpanded
                  ? 'h-full h-[100dvh] max-h-[100dvh] rounded-none sm:rounded-3xl border-0 sm:border sm:h-[min(780px,calc(100dvh-4.5rem))] sm:max-h-[min(780px,calc(100dvh-4.5rem))]'
                  : 'h-[min(500px,calc(100dvh-5.5rem))] max-h-[calc(100dvh-5.5rem)] sm:h-[550px] sm:max-h-[calc(100dvh-6rem)] rounded-3xl border'
              }`}
            >
              {/* Cabecera Estética */}
              <div
                className="relative bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 px-4 sm:px-5 py-3 sm:py-3.5 text-white flex items-center justify-between border-b border-slate-800/80 shrink-0 z-20"
                style={{
                  paddingTop: isExpanded ? 'max(env(safe-area-inset-top, 0px), 0.875rem)' : undefined,
                }}
              >
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="relative flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-sm sm:text-base text-white leading-tight">
                        CentroAI
                      </h3>
                      <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 text-[10px] font-medium border border-emerald-500/20">
                        Online
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-tight truncate mt-0.5">
                      Asesor virtual de Centronea
                    </p>
                  </div>
                </div>

                {/* Controles de ventana ordenados, accesibles y con target táctil óptimo */}
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsExpanded((prev) => !prev)}
                    title={isExpanded ? 'Restaurar tamaño normal' : 'Agrandar pantalla'}
                    aria-label={isExpanded ? 'Restaurar tamaño normal' : 'Agrandar pantalla'}
                    className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 active:bg-slate-700/80 transition active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center min-w-[38px] min-h-[38px]"
                  >
                    {isExpanded ? (
                      <Minimize2 className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    ) : (
                      <Maximize2 className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isListening || isVoiceProcessing) cancelListening();
                      resetChat();
                    }}
                    title="Reiniciar chat"
                    aria-label="Reiniciar chat"
                    className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 active:bg-slate-700/80 transition active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center min-w-[38px] min-h-[38px]"
                  >
                    <RotateCcw className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 active:bg-rose-500/20 transition active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center min-w-[38px] min-h-[38px]"
                    aria-label="Cerrar chat"
                    title="Cerrar chat"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Mensajes con aislamiento estricto de scroll (overscroll-contain) */}
              <div className="relative flex-1 min-h-0 flex flex-col overscroll-contain">
                <div
                  ref={messagesContainerRef}
                  onScroll={handleScroll}
                  onWheel={handleUserWheelOrTouch}
                  onTouchMove={handleUserWheelOrTouch}
                  className="flex-1 p-3 xs:p-3.5 sm:p-4 overflow-y-auto overscroll-contain touch-pan-y space-y-3 sm:space-y-3.5 bg-slate-50/60 dark:bg-slate-950/60 text-xs sm:text-sm"
                >
                  {messages.map((m, idx) => (
                    <ChatMessageItem
                      key={m.id}
                      message={m}
                      isUser={m.role === 'user'}
                      isLast={idx === messages.length - 1}
                      isLoading={isLoading}
                      messagesLength={messages.length}
                      onRegenerate={regenerateLastResponse}
                      onCloseChat={handleClose}
                      activeCar={activeCar}
                      messages={messages}
                    />
                  ))}

                  {/* Indicador de escribiendo con estilo CentroAI */}
                  {isWaitingForResponse && (
                    <div role="status" aria-live="polite" className="flex items-center justify-start">
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl rounded-bl-xs px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center gap-2 shadow-xs sm:shadow-sm">
                        <span className="text-xs text-slate-400 font-medium mr-1">CentroAI está pensando</span>
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-accent-500 motion-safe:animate-bounce" />
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-amber-400 motion-safe:animate-bounce [animation-delay:0.15s]" />
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-orange-500 motion-safe:animate-bounce [animation-delay:0.3s]" />
                      </div>
                    </div>
                  )}

                  {/* Sugerencias Rápidas de CentroAI */}
                  {messages.length === 1 && (
                    <ChatSuggestionsBar activeCar={activeCar} onSelect={handleSendMessage} />
                  )}

                  {/* Tarjeta de Fallback a WhatsApp con Miguel */}
                  {errorFallback && (
                    <div className="mt-3 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs flex flex-col gap-2.5">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
                        <span className="font-medium">¿Preferís atención personalizada directa con el titular?</span>
                      </div>
                      <MiguelWhatsAppButton messages={messages} activeCar={activeCar} />
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* Botón flotante para descender cuando el usuario sube a leer */}
                <AnimatePresence>
                  {showScrollBottom && (
                    <motion.button
                      type="button"
                      initial={{ opacity: 0, y: 10, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.9 }}
                      transition={{ duration: 0.15 }}
                      onClick={() => scrollToBottom(true)}
                      className="absolute bottom-3 right-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/90 dark:bg-slate-800/90 text-white shadow-lg border border-slate-700/60 text-xs backdrop-blur-md hover:bg-accent-600 dark:hover:bg-accent-600 transition-colors shadow-accent-950/30 active:scale-95 cursor-pointer"
                      aria-label="Ir al último mensaje"
                      title="Ir al último mensaje"
                    >
                      <ArrowDown className="w-3.5 h-3.5 text-accent-400" />
                      <span className="font-medium">Abajo</span>
                      {isLoading && (
                        <span className="w-2 h-2 rounded-full bg-accent-400 animate-ping" />
                      )}
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>

              {/* Visualizador de estado cuando está escuchando o procesando audio con Gemini */}
              <ChatVoiceIndicator
                isListening={isListening}
                isVoiceProcessing={isVoiceProcessing}
                voiceError={voiceError}
                isVoiceErrorDismissed={isVoiceErrorDismissed}
                onDismissVoiceError={() => {
                  setIsVoiceErrorDismissed(true);
                  if (typeof setVoiceError === 'function') {
                    setVoiceError('');
                  }
                }}
                onCancelVoice={handleCancelVoice}
              />

              {/* Barra de Entrada de CentroAI */}
              <ChatInputForm
                input={input}
                setInput={setInput}
                inputRef={inputRef}
                isLoading={isLoading}
                isListening={isListening}
                isVoiceProcessing={isVoiceProcessing}
                onSubmit={() => {
                  if (isLoading) {
                    cancelResponse();
                    return;
                  }
                  if (isListening) {
                    stopListening(true);
                    return;
                  }
                  handleSendMessage();
                }}
                onCancelResponse={cancelResponse}
                onCancelVoice={handleCancelVoice}
                onToggleVoice={() => {
                  setIsVoiceErrorDismissed(false);
                  if (isListening) {
                    stopListening(false);
                  } else {
                    handleStartVoice();
                  }
                }}
                onOpenLive={() => {
                  if (isListening || isVoiceProcessing) handleCancelVoice();
                  setIsLiveOpen(true);
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Dedicado CentroAI LIVE */}
      {isLiveOpen && (
        <React.Suspense fallback={null}>
          <CentroAILiveModal
            isOpen={isLiveOpen}
            onClose={() => setIsLiveOpen(false)}
            initialMessages={messages}
          />
        </React.Suspense>
      )}
    </>
  );
}
