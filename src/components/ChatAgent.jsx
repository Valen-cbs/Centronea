import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Send, 
  Square,
  Maximize2,
  Minimize2,
  Sparkles, 
  RotateCcw, 
  AlertCircle,
  Car,
  CreditCard,
  ShieldCheck,
  ArrowRight,
  HelpCircle,
  ExternalLink,
  Mic,
  ArrowDown,
  Radio,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import CentroAIRobot from './CentroAIRobot.jsx';
import CentroAISittingRobot from './CentroAISittingRobot.jsx';
import CentroAIPeekingRobot from './CentroAIPeekingRobot.jsx';
import CentroAILiveModal from './CentroAILiveModal.jsx';
import MiguelWhatsAppButton from './MiguelWhatsAppButton.jsx';
import { useChatAgent } from '../hooks/useChatAgent.js';
import { useVoiceInput } from '../hooks/useVoiceInput.js';
import { useScrollIsolation } from '../hooks/useScrollIsolation.js';

const SUGGESTIONS = [
  { label: 'Ver autos en stock', icon: Car, prompt: '¿Qué autos tienen disponibles en stock actualmente?' },
  { label: 'Opciones de financiación', icon: CreditCard, prompt: '¿Cómo funciona la financiación y qué anticipo se necesita?' },
  { label: 'Garantía y revisión', icon: ShieldCheck, prompt: '¿Qué garantía mecánica tienen los autos usados?' },
  { label: 'Quiero entregar mi usado', icon: RotateCcw, prompt: '¿Aceptan permutas o autos usados como parte de pago?' },
];

// Renderizador de Markdown simple para links, WhatsApp y negrita
const renderMessageContent = (content, setIsOpen) => {
  if (!content) return null;

  const lines = content.split('\n');

  return lines.map((line, lineIdx) => {
    if (!line.trim()) {
      return <div key={lineIdx} className="h-2" />;
    }

    const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
    const parts = [];
    let lastIdx = 0;
    let match;

    while ((match = linkRegex.exec(line)) !== null) {
      const matchStart = match.index;
      const fullMatch = match[0];
      const linkText = match[1];
      const linkUrl = match[2];

      if (matchStart > lastIdx) {
        parts.push(line.substring(lastIdx, matchStart));
      }

      const isInternalCar = linkUrl.startsWith('/auto/');
      const isWhatsApp = linkUrl.startsWith('whatsapp:') || linkUrl.includes('wa.me') || linkUrl.toLowerCase().includes('whatsapp');

      if (isWhatsApp) {
        let customUrl = null;
        if (linkUrl.startsWith('http')) {
          customUrl = linkUrl;
        }
        parts.push(
          <MiguelWhatsAppButton
            key={`${lineIdx}-${matchStart}`}
            customUrl={customUrl}
            customText={linkText !== 'Hablar con Miguel por WhatsApp' && linkText !== 'whatsapp:miguel' ? linkText : undefined}
          />
        );
      } else if (isInternalCar) {
        parts.push(
          <Link
            key={`${lineIdx}-${matchStart}`}
            to={linkUrl}
            onClick={() => setIsOpen(false)}
            className="inline-flex items-center gap-1.5 my-0.5 px-2.5 py-1 rounded-lg bg-accent-500/10 hover:bg-accent-500/20 text-accent-600 dark:text-accent-400 font-semibold border border-accent-500/20 transition-all hover:scale-[1.02]"
          >
            <span>{linkText}</span>
            <ArrowRight className="w-3.5 h-3.5 text-accent-500 inline" />
          </Link>
        );
      } else {
        parts.push(
          <a
            key={`${lineIdx}-${matchStart}`}
            href={linkUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-accent-600 dark:text-accent-400 underline font-semibold hover:text-accent-700"
          >
            {linkText}
            <ExternalLink className="w-3 h-3 inline" />
          </a>
        );
      }

      lastIdx = matchStart + fullMatch.length;
    }

    if (lastIdx < line.length) {
      parts.push(line.substring(lastIdx));
    }

    const formattedParts = parts.map((part, pIdx) => {
      if (typeof part !== 'string') return part;

      const boldParts = part.split(/(\*\*[^*]+\*\*)/g);
      return boldParts.map((bPart, bIdx) => {
        if (bPart.startsWith('**') && bPart.endsWith('**')) {
          return (
            <strong key={`${lineIdx}-${pIdx}-${bIdx}`} className="font-semibold text-slate-950 dark:text-white">
              {bPart.slice(2, -2)}
            </strong>
          );
        }
        return bPart;
      });
    });

    return (
      <p key={lineIdx} className={lineIdx > 0 ? 'mt-2' : ''}>
        {formattedParts}
      </p>
    );
  });
};

const ChatMessageItem = React.memo(function ChatMessageItem({
  message,
  isUser,
  isLast,
  isLoading,
  messagesLength,
  onRegenerate,
  onCloseChat,
}) {
  if (!isUser && !message.content) return null;

  return (
    <div
      className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      {!isUser && (
        <div className="shrink-0 mt-1">
          <CentroAIRobot size="xs" glow={false} animated={false} />
        </div>
      )}

      <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} max-w-[85%]`}>
        <div
          className={`rounded-2xl px-4 py-3 shadow-sm ${
            isUser
              ? 'bg-gradient-to-r from-accent-600 to-amber-600 dark:from-accent-500 dark:to-amber-600 text-white shadow-sm shadow-accent-600/20 rounded-br-xs'
              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-800 rounded-bl-xs leading-relaxed'
          }`}
        >
          {renderMessageContent(message.content, onCloseChat)}
        </div>

        {/* Botón para volver a generar la respuesta si no conformó o reintentar consulta cancelada */}
        {isLast && !isLoading && messagesLength > 1 && (
          <button
            type="button"
            onClick={onRegenerate}
            title={isUser ? 'Reintentar esta consulta' : 'Volver a generar otra respuesta'}
            className={`mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400 hover:text-accent-500 transition px-2 py-0.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/80 ${
              isUser ? 'mr-1' : 'ml-1'
            }`}
          >
            <RotateCcw className="w-3 h-3" />
            <span>{isUser ? 'Reintentar consulta' : 'Volver a generar respuesta'}</span>
          </button>
        )}
      </div>
    </div>
  );
});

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
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 25, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className={`fixed bottom-2 sm:bottom-4 right-2 sm:right-5 z-50 pointer-events-none transition-all duration-300 ease-out ${
              isExpanded
                ? 'w-[calc(100vw-1rem)] sm:w-[680px] lg:w-[760px] xl:w-[820px]'
                : 'w-[calc(100vw-1rem)] sm:w-[420px]'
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
              className={`relative w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden backdrop-blur-2xl overscroll-contain pointer-events-auto transition-all duration-300 ease-out ${
                isExpanded
                  ? 'h-[calc(100vh-5.5rem)] max-h-[calc(100vh-5.5rem)] sm:h-[calc(100vh-6rem)] sm:max-h-[760px]'
                  : 'h-[440px] sm:h-[550px] max-h-[72vh] sm:max-h-[80vh]'
              }`}
            >
              {/* Cabecera Estética */}
              <div className="relative bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 px-5 py-4 text-white flex items-center justify-between border-b border-slate-800/80">
                <div className="flex items-center gap-3">
                  <div className="relative flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-accent-500/20 to-orange-600/20 border border-accent-400/30">
                    <Sparkles className="w-4 h-4 text-accent-400 animate-pulse" />
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full ring-2 ring-slate-900" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base bg-gradient-to-r from-white via-amber-100 to-accent-400 bg-clip-text text-transparent leading-tight">
                      CentroAI
                    </h3>
                  </div>
                </div>

                {/* Controles de ventana ordenados y profesionales */}
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsExpanded((prev) => !prev)}
                    title={isExpanded ? 'Restaurar tamaño normal' : 'Agrandar pantalla'}
                    aria-label={isExpanded ? 'Restaurar tamaño normal' : 'Agrandar pantalla'}
                    className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition active:scale-95 cursor-pointer"
                  >
                    {isExpanded ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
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
                    className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition active:scale-95 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition active:scale-95"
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
                  <div className="pt-1.5 space-y-2">
                    <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1 flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 text-accent-500" />
                      Consultas frecuentes:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {SUGGESTIONS.map((item, idx) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={idx}
                            onClick={() => handleSendMessage(item.prompt)}
                            className="flex items-center gap-2 text-left text-xs bg-white dark:bg-slate-900 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2.5 transition-all shadow-xs hover:border-slate-300 dark:hover:border-slate-700 group cursor-pointer"
                          >
                            <Icon className="w-4 h-4 text-accent-500 group-hover:scale-110 transition-transform shrink-0" />
                            <span className="font-medium leading-snug">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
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
            <AnimatePresence>
              {isListening && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="px-4 py-2 bg-rose-500/10 dark:bg-rose-500/15 border-t border-rose-500/20 flex items-center justify-between text-xs text-rose-600 dark:text-rose-400 overflow-hidden"
                >
                  <div className="flex items-center gap-2 font-medium">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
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
                  className="px-4 py-2 bg-accent-500/10 dark:bg-accent-500/15 border-t border-accent-500/20 flex items-center gap-2 text-xs text-accent-600 dark:text-accent-400 overflow-hidden font-medium"
                >
                  <Sparkles className="w-3.5 h-3.5 text-accent-500 animate-spin shrink-0" />
                  <span className="flex-1 font-semibold">Procesando audio...</span>
                  <button
                    type="button"
                    onClick={handleCancelVoice}
                    className="text-slate-400 hover:text-rose-500 p-1 rounded-lg transition shrink-0 cursor-pointer"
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
                      <p className="font-bold text-slate-900 dark:text-white">
                        Micrófono bloqueado
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Permití el acceso al micrófono en el ícono del candado arriba para hablar.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsVoiceErrorDismissed(true);
                        if (typeof setVoiceError === 'function') {
                          setVoiceError('');
                        }
                      }}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg transition shrink-0 cursor-pointer"
                      title="Cerrar aviso"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Barra de Entrada de CentroAI (Ordenada, profesional y espaciosa) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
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
              className="p-2 sm:p-2.5 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 sm:gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && isListening) {
                    e.preventDefault();
                    handleCancelVoice();
                  }
                }}
                placeholder={
                  isLoading
                    ? 'CentroAI respondiendo...'
                    : isListening
                    ? 'Escuchando tu voz...'
                    : isVoiceProcessing
                    ? 'Procesando tu voz...'
                    : 'Escribí tu consulta...'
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
                  onClick={handleCancelVoice}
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
                  onClick={() => {
                    setIsVoiceErrorDismissed(false);
                    if (isListening) {
                      stopListening(true);
                    } else {
                      handleStartVoice();
                    }
                  }}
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
                  onClick={cancelResponse}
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
              ) : (
                <motion.button
                  layout
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  type="button"
                  onClick={() => {
                    if (isListening) handleCancelVoice();
                    setIsLiveOpen(true);
                  }}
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
              )}
            </form>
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
