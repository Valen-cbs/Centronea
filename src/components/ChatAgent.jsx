import React, { useState, useEffect, useRef, useCallback } from 'react';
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
import CentroAIRobot from './CentroAIRobot.jsx';
import CentroAISittingRobot from './CentroAISittingRobot.jsx';
import CentroAIPeekingRobot from './CentroAIPeekingRobot.jsx';
import CentroAILiveModal from './CentroAILiveModal.jsx';
import MiguelWhatsAppButton from './MiguelWhatsAppButton.jsx';
import ChatMessageItem from './chat/ChatMessageItem.jsx';
import ChatSuggestionsBar from './chat/ChatSuggestionsBar.jsx';
import ChatVoiceIndicator from './chat/ChatVoiceIndicator.jsx';
import ChatInputForm from './chat/ChatInputForm.jsx';
import { useChatAgent } from '../hooks/useChatAgent.js';
import { useVoiceInput } from '../hooks/useVoiceInput.js';
import { useScrollIsolation } from '../hooks/useScrollIsolation.js';

export default function ChatAgent() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isButtonHovered, setIsButtonHovered] = useState(false);
  const [isLiveOpen, setIsLiveOpen] = useState(false);
  const [showLiveLabel, setShowLiveLabel] = useState(false);

  const handleCloseChat = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    if (!isOpen) {
      setIsExpanded(false);
      setShowLiveLabel(false);
    } else {
      setShowLiveLabel(true);
      const timer = setTimeout(() => {
        setShowLiveLabel(false);
      }, 3000);
      return () => clearTimeout(timer);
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
  } = useChatAgent(isOpen);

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
    isSupported: isVoiceSupported,
    errorMessage: voiceError,
    setErrorMessage: setVoiceError,
    startListening,
    stopListening,
    cancelListening,
  } = useVoiceInput({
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
      inputRef.current?.focus();
    },
  });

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

  return (
    <>
      {/* Botón Flotante Llamativo de CentroAI */}
      <div 
        className={`fixed bottom-3 sm:bottom-5 right-3 sm:right-5 z-40 transition-all duration-300 ${
          isOpen ? 'opacity-0 pointer-events-none translate-y-4 scale-90' : 'opacity-100 translate-y-0 scale-100'
        }`}
        onMouseEnter={() => setIsButtonHovered(true)}
        onMouseLeave={() => setIsButtonHovered(false)}
      >
        {/* Robot que se asoma periódicamente desde el chat al navegar por el catálogo o inmediatamente por hover */}
        <CentroAIPeekingRobot
          isOpen={isOpen}
          isHoveredExternal={isButtonHovered}
          onOpenChat={() => setIsOpen(true)}
        />

        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setIsOpen(true)}
          className="relative z-10 flex items-center gap-2 sm:gap-3.5 pl-2 sm:pl-3 pr-3 sm:pr-5 py-2 sm:py-2.5 rounded-full bg-slate-900/90 dark:bg-slate-950/90 text-white shadow-2xl shadow-accent-600/25 border border-accent-400/30 backdrop-blur-xl group hover:border-accent-400/60 transition-all"
          aria-label="Abrir asistente virtual CentroAI"
        >
          {/* Anillo de resplandor animado */}
          <span className="absolute -inset-0.5 rounded-full bg-gradient-to-r from-accent-500 via-amber-400 to-orange-500 opacity-40 blur-sm group-hover:opacity-75 transition duration-500 -z-10" />

          {/* Personaje Robotito CentroAI */}
          <div className="relative flex items-center">
            <CentroAIRobot size="responsive" glow={true} />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 sm:w-3 sm:h-3 bg-emerald-400 rounded-full ring-2 ring-slate-900 animate-pulse" />
          </div>

          <div className="flex flex-col text-left">
            <span className="text-sm font-bold bg-gradient-to-r from-accent-400 via-amber-200 to-white bg-clip-text text-transparent">
              CentroAI
            </span>
            <span className="hidden sm:block text-xs text-slate-300 dark:text-slate-400 font-medium leading-none mt-0.5">
              ¿Dudas con tu auto?
            </span>
          </div>
        </motion.button>
      </div>

      {/* Ventana de Chat de CentroAI */}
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
            initial={{ opacity: 0, y: 25, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className={`fixed z-50 pointer-events-none transition-all duration-300 ease-out ${
                isExpanded
                  ? 'inset-0 sm:inset-auto sm:bottom-5 sm:right-5 w-full sm:w-[680px] lg:w-[760px] xl:w-[820px] sm:max-w-[calc(100vw-2.5rem)] flex flex-col justify-end'
                  : 'bottom-2 sm:bottom-5 right-2 sm:right-5 left-2 sm:left-auto w-auto sm:w-[420px]'
              }`}
            >
              {/* Robot sentado interactivo que se asoma y vive sobre el marco superior (desaparece con salto al agrandar la pantalla para no cortarse) */}
              <AnimatePresence mode="wait">
                {!isExpanded && (
                  <motion.div
                    key="sitting-robot-ledge"
                    initial={{ opacity: 0, x: 50, y: -35, scale: 0.5, rotate: 18 }}
                    animate={{ opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }}
                    exit={{
                      opacity: [1, 0.9, 0],
                      x: [0, 40, 95], // Salto hacia el otro lado
                      y: [0, -40, 25], // Salto en arco hacia arriba y luego cayendo detrás
                      scale: [1, 1.06, 0.35], // Se achica en perspectiva alejándose
                      rotate: [0, -12, 28], // Giro dinámico en el salto
                      transition: {
                        duration: 0.45,
                        times: [0, 0.35, 1],
                        ease: 'easeInOut',
                      },
                    }}
                    transition={{
                      type: 'spring',
                      damping: 17,
                      stiffness: 220,
                    }}
                    className="absolute -top-[76px] sm:-top-[88px] left-6 sm:left-8 z-30 pointer-events-auto"
                  >
                    <CentroAISittingRobot
                      isOpen={isOpen}
                      isThinking={isLoading || isVoiceProcessing}
                      isListening={isListening}
                      lastQuery={lastUserQuery}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Ventana de Chat con esquinas redondeadas y scroll contenido */}
              <div
                ref={chatWindowRef}
                className={`relative w-full bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden backdrop-blur-2xl overscroll-contain pointer-events-auto transition-all duration-300 ease-out ${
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
                    <div className="relative flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-accent-500/20 to-orange-600/20 border border-accent-400/30 shrink-0">
                      <Sparkles className="w-4 h-4 text-accent-400 animate-pulse" />
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full ring-2 ring-slate-900" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm sm:text-base bg-gradient-to-r from-white via-amber-100 to-accent-400 bg-clip-text text-transparent leading-tight truncate">
                        CentroAI
                      </h3>
                      <span className="hidden sm:inline-block text-[10px] text-emerald-400 font-medium tracking-wide">
                        Asesor Virtual Online
                      </span>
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
                        if (isListening) stopListening(false);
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
                      onClick={() => setIsOpen(false)}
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
                className="flex-1 p-4 overflow-y-auto overscroll-contain touch-pan-y space-y-3.5 bg-slate-50/60 dark:bg-slate-950/60 text-sm"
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
                    onCloseChat={handleCloseChat}
                  />
                ))}

                {/* Indicador de escribiendo con estilo CentroAI (visible mientras se espera la primera respuesta) */}
                {isLoading && (
                  messages[messages.length - 1]?.role === 'user' ||
                  (messages[messages.length - 1]?.role === 'assistant' && !messages[messages.length - 1]?.content)
                ) && (
                  <div className="flex items-center gap-2.5 justify-start">
                    <div className="shrink-0">
                      <CentroAIRobot size="xs" glow={false} animated={true} />
                    </div>
                    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl rounded-bl-xs px-4 py-3 flex items-center gap-2 shadow-sm">
                      <span className="text-xs text-slate-400 font-medium mr-1">CentroAI está pensando</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-accent-500 animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce [animation-delay:0.15s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-bounce [animation-delay:0.3s]" />
                      <button
                        type="button"
                        onClick={cancelResponse}
                        className="ml-2 pl-2 border-l border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 transition cursor-pointer"
                        title="Cancelar respuesta"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {/* Sugerencias Rápidas de CentroAI */}
                {messages.length === 1 && (
                  <ChatSuggestionsBar onSelect={handleSendMessage} />
                )}

                {/* Tarjeta de Fallback a WhatsApp con Miguel */}
                {errorFallback && (
                  <div className="mt-3 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs flex flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
                      <span className="font-medium">¿Preferís atención personalizada directa con el titular?</span>
                    </div>
                    <MiguelWhatsAppButton customText="Hola Miguel, vengo del sitio web de Centronea y me gustaría hacerte una consulta directa." />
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

            {/* Barra de Entrada de CentroAI (Ordenada, profesional y espaciosa) */}
            <ChatInputForm
              input={input}
              setInput={setInput}
              inputRef={inputRef}
              isLoading={isLoading}
              isListening={isListening}
              isVoiceProcessing={isVoiceProcessing}
              isVoiceSupported={isVoiceSupported}
              showLiveLabel={showLiveLabel}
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
                  stopListening(true);
                } else {
                  handleStartVoice();
                }
              }}
              onOpenLive={() => {
                if (isListening) handleCancelVoice();
                setIsLiveOpen(true);
              }}
            />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Dedicado CentroAI LIVE (Voz Pura Manos Libres con Orbe Neuronal) */}
      <CentroAILiveModal
        isOpen={isLiveOpen}
        onClose={() => setIsLiveOpen(false)}
        initialMessages={messages}
      />
    </>
  );
}
