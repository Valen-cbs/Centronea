import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { 
  X, 
  Maximize2, 
  Minimize2, 
  RotateCcw, 
  AlertCircle, 
  ArrowDown 
} from 'lucide-react';
import './chat-window.css';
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
  const prefersReducedMotion = useReducedMotion();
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

  // La altura disponible empieza debajo de la cabecera real del sitio.
  useEffect(() => {
    if (!isOpen) return;
    const header = document.querySelector('header');
    const updateHeaderBoundary = () => {
      chatWindowRef.current?.style.setProperty(
        '--chat-header-bottom',
        `${Math.ceil(header?.getBoundingClientRect().bottom || 0)}px`,
      );
    };
    updateHeaderBoundary();
    const observer = header && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(updateHeaderBoundary)
      : null;
    observer?.observe(header);
    window.addEventListener('resize', updateHeaderBoundary);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateHeaderBoundary);
    };
  }, [isOpen]);

  // Aislamiento estricto de scroll: previene solapamiento con catálogo especialmente al agrandar pantalla
  useScrollIsolation({
    containerRef: chatWindowRef,
    scrollableRef: messagesContainerRef,
    isActive: isOpen,
    isExpanded,
  });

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

  const isWaitingForResponse = isLoading && !messages[messages.length - 1]?.content;

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="chat-main-window"
            ref={chatWindowRef}
            role="region"
            aria-label="Conversación con CentroAI"
            data-expanded={isExpanded}
            layout={!prefersReducedMotion}
            layoutDependency={isExpanded}
            initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 16, scale: prefersReducedMotion ? 1 : 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: prefersReducedMotion ? 0 : 12, scale: prefersReducedMotion ? 1 : 0.98 }}
            transition={{
              layout: { duration: prefersReducedMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] },
              default: { duration: prefersReducedMotion ? 0 : 0.18, ease: 'easeOut' },
            }}
            style={{ borderRadius: isExpanded ? 0 : 28 }}
            className={`centroai-chat fixed z-50 bg-white dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 shadow-2xl overflow-hidden overscroll-contain pointer-events-auto ${
              isExpanded
                ? 'inset-0 w-full'
                : 'bottom-[max(0.5rem,env(safe-area-inset-bottom))] sm:bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-2 sm:right-5 left-2 sm:left-auto w-auto sm:w-[400px]'
            }`}
          >
            {/* La corrección de escala mantiene el texto y los controles sin deformaciones. */}
            <motion.div
              layout={prefersReducedMotion ? false : 'position'}
              layoutDependency={isExpanded}
              transition={{ layout: { duration: prefersReducedMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] } }}
              className="centroai-chat-content flex h-full min-h-0 w-full flex-col"
            >
              {/* Cabecera Estética */}
              <div
                className="relative bg-white dark:bg-zinc-950 px-3 sm:px-5 py-3 sm:py-4 flex items-center justify-between border-b border-zinc-200/70 dark:border-zinc-800 shrink-0 z-20"
              >
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-orange-50 text-orange-600 ring-1 ring-inset ring-orange-200/60 dark:bg-orange-500/10 dark:text-orange-400 dark:ring-orange-400/20">
                    <svg viewBox="0 0 24 24" className="block h-6 w-6" fill="none" focusable="false">
                      <path d="M19 6C17.5 4.5 15.7 4 13.5 4C9 4 5 7.4 5 12C5 16.6 9 20 13.5 20C15.7 20 17.5 19.5 19 18" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm sm:text-base text-zinc-900 dark:text-zinc-100 leading-tight">CentroAI</h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight mt-1">Asesor virtual</p>
                  </div>
                </div>

                {/* Controles de ventana ordenados, accesibles y con target táctil óptimo */}
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsExpanded((prev) => !prev)}
                    title={isExpanded ? 'Restaurar tamaño normal' : 'Agrandar pantalla'}
                    aria-label={isExpanded ? 'Restaurar tamaño normal' : 'Agrandar pantalla'}
                    className="p-2 rounded-full text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 active:bg-zinc-200 transition active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center min-w-[38px] min-h-[38px]"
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
                    className="p-2 rounded-full text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 active:bg-zinc-200 transition active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center min-w-[38px] min-h-[38px]"
                  >
                    <RotateCcw className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="p-2 rounded-full text-zinc-500 bg-zinc-100 dark:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white active:bg-zinc-200 transition active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center min-w-[38px] min-h-[38px]"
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
                  className="centroai-messages flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto overscroll-contain touch-pan-y space-y-5 bg-[#f5f5f7] dark:bg-zinc-950 text-sm"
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
                      <div className="bg-white dark:bg-zinc-900 rounded-[20px] rounded-bl-md px-4 py-3 flex items-center gap-1.5">
                        <span className="sr-only">CentroAI está escribiendo</span>
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-zinc-400 motion-safe:animate-bounce" />
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-zinc-400 motion-safe:animate-bounce [animation-delay:0.15s]" />
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-zinc-400 motion-safe:animate-bounce [animation-delay:0.3s]" />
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

                  <div ref={messagesEndRef} className="!mt-0" />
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
                      className="absolute bottom-3 right-4 z-20 flex min-h-[38px] items-center gap-1.5 px-3 py-2 rounded-full bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-100 shadow-md border border-zinc-200 dark:border-zinc-700 text-xs transition-colors active:scale-95 cursor-pointer touch-manipulation"
                      aria-label="Ir al último mensaje"
                      title="Ir al último mensaje"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                      <span className="font-medium">Último mensaje</span>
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
            </motion.div>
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
