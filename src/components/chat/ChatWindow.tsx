import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { 
  X, 
  Maximize2, 
  Minimize2, 
  MessageSquarePlus,
  AlertCircle
} from 'lucide-react';
import './chat-window.css';
import MiguelWhatsAppButton from '../MiguelWhatsAppButton.jsx';
import ChatMessageItem from './ChatMessageItem.jsx';
import ChatSuggestionsBar from './ChatSuggestionsBar.jsx';
import ChatVoiceIndicator from './ChatVoiceIndicator.jsx';
import ChatInputForm from './ChatInputForm.jsx';
import { useLocation } from 'react-router-dom';
import { useChatAgent } from '../../hooks/useChatAgent.js';
import { useChatScroll } from '../../hooks/useChatScroll.js';
import type { ChatMessage } from '../../types/domain.js';
import { useVoiceInput } from '../../hooks/useVoiceInput.js';
import { useScrollIsolation } from '../../hooks/useScrollIsolation.js';
import { resolveActiveCar } from '../../lib/activeCarContext.js';

export default function ChatWindow({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const prefersReducedMotion = useReducedMotion();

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
    inputError,
    setInput,
    isLoading,
    errorFallback,
    inputRef,
    handleSendMessage,
    resetChat,
    cancelResponse
  } = useChatAgent(activeCar);

  const turns = messages.reduce<ChatMessage[][]>((groups, message) => {
    const previous = groups.at(-1);
    if (!previous || message.role === 'user') groups.push([message]);
    else previous.push(message);
    return groups;
  }, []);
  const latestTurn = turns.at(-1);
  const isWelcome = messages.length === 1 && messages[0]?.id === 'init-1';
  const { messagesContainerRef, latestTurnRef } = useChatScroll(isOpen, isWelcome ? undefined : latestTurn?.[0]?.id);

  const chatWindowRef = useRef<HTMLDivElement>(null);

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
    if (header) observer?.observe(header);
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
    nativeScrolling: true,
  });

  const [isVoiceErrorDismissed, setIsVoiceErrorDismissed] = useState(false);
  const preVoiceInputRef = useRef('');
  const dictatedText = useRef('');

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
      dictatedText.current = autoSend ? '' : clean;
      setInput(clean);
      if (autoSend) {
        handleSendMessage(clean, 'voice');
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
  }, [isOpen, isListening, isVoiceProcessing, cancelListening]);

  const handleClose = () => {
    if (isListening || isVoiceProcessing) cancelListening();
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
            className="centroai-chat fixed z-50 overflow-hidden overscroll-contain border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-950"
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
                    <MessageSquarePlus className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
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

              <div
                ref={messagesContainerRef}
                tabIndex={0}
                role="region"
                aria-label="Historial de mensajes"
                className="centroai-messages relative flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y bg-white px-4 py-4 text-sm dark:bg-zinc-950 sm:px-5 sm:py-5"
              >
                <div className="mx-auto max-w-[34rem] space-y-6">
                  {turns.map(turn => {
                    const isLatest = turn === latestTurn && !isWelcome;
                    return (
                      <div
                        key={turn[0].id}
                        ref={isLatest ? latestTurnRef : undefined}
                        className={isLatest ? 'centroai-latest-turn' : undefined}
                      >
                        <div className="space-y-4">
                          {turn.map(message => (
                            <ChatMessageItem
                              key={message.id}
                              message={message}
                              isWelcome={isWelcome}
                              isStreaming={isLoading && message.id === messages.at(-1)?.id}
                              onCloseChat={handleClose}
                              activeCar={activeCar}
                              messages={messages}
                            />
                          ))}
                          {isLatest && errorFallback && (
                            <div className="grid justify-items-start gap-2 rounded-xl border border-zinc-200 px-3 py-3 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
                              <div className="flex items-center gap-2 font-medium">
                                <AlertCircle aria-hidden="true" className="size-4 shrink-0 text-accent-600 dark:text-accent-400" />
                                Atención personalizada
                              </div>
                              <MiguelWhatsAppButton messages={messages} activeCar={activeCar} />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {isWelcome && <ChatSuggestionsBar activeCar={activeCar} onSelect={handleSendMessage} />}
                </div>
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
                inputError={inputError}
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
                  const mode = dictatedText.current && input.trim() === dictatedText.current ? 'voice' : undefined;
                  dictatedText.current = '';
                  if (mode) handleSendMessage(undefined, mode); else handleSendMessage();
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
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </>
  );
}
