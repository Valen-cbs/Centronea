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
            className="inline-flex items-center gap-1.5 my-0.5 px-2.5 py-1 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 font-semibold border border-sky-500/20 transition-all hover:scale-[1.02]"
          >
            <span>{linkText}</span>
            <ArrowRight className="w-3.5 h-3.5 text-sky-500 inline" />
          </Link>
        );
      } else {
        parts.push(
          <a
            key={`${lineIdx}-${matchStart}`}
            href={linkUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 underline font-semibold hover:text-sky-700"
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
              ? 'bg-gradient-to-r from-sky-600 to-blue-600 text-white rounded-br-xs'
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
            className={`mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400 hover:text-sky-500 transition px-2 py-0.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/80 ${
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

  const handleCloseChat = useCallback(() => setIsOpen(false), []);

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
  } = useChatAgent(isOpen);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        scrollToBottom(false);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isExpanded, isOpen, scrollToBottom]);

  const [isVoiceErrorDismissed, setIsVoiceErrorDismissed] = useState(false);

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
      setInput(clean);
      if (autoSend) {
        handleSendMessage(clean);
      }
    },
    onStop: () => {
      inputRef.current?.focus();
    },
  });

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
          className="relative z-10 flex items-center gap-2 sm:gap-3.5 pl-2 sm:pl-3 pr-3 sm:pr-5 py-2 sm:py-2.5 rounded-full bg-slate-900/90 dark:bg-slate-950/90 text-white shadow-2xl shadow-sky-600/30 border border-sky-400/30 backdrop-blur-xl group hover:border-sky-400/60 transition-all"
          aria-label="Abrir asistente virtual CentroAI"
        >
          {/* Anillo de resplandor animado */}
          <span className="absolute -inset-0.5 rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-blue-600 opacity-40 blur-sm group-hover:opacity-75 transition duration-500 -z-10" />

          {/* Personaje Robotito CentroAI */}
          <div className="relative flex items-center">
            <CentroAIRobot size="responsive" glow={true} />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 sm:w-3 sm:h-3 bg-emerald-400 rounded-full ring-2 ring-slate-900 animate-pulse" />
          </div>

          <div className="flex flex-col text-left">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold bg-gradient-to-r from-sky-400 via-cyan-200 to-white bg-clip-text text-transparent">
                CentroAI
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsLiveOpen(true);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-red-500/20 text-red-400 text-[10px] font-bold border border-red-500/30 hover:bg-red-500/30 transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-xs"
                title="Abrir CentroAI LIVE (Modo conversación por voz)"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-ping" />
                LIVE
              </button>
            </div>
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
                ? 'w-[calc(100vw-1rem)] sm:w-[580px] lg:w-[620px]'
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
              className={`relative w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden backdrop-blur-2xl overscroll-contain pointer-events-auto transition-all duration-300 ease-out ${
                isExpanded
                  ? 'h-[90vh] max-h-[90vh] sm:h-[720px] sm:max-h-[88vh]'
                  : 'h-[440px] sm:h-[550px] max-h-[72vh] sm:max-h-[80vh]'
              }`}
            >
              {/* Cabecera Estética */}
              <div className="relative bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 px-5 py-4 text-white flex items-center justify-between border-b border-slate-800/80">
                <div className="flex items-center gap-3">
                  <div className="relative flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-sky-500/20 to-blue-600/20 border border-sky-400/30">
                    <Sparkles className="w-4 h-4 text-sky-400 animate-pulse" />
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full ring-2 ring-slate-900" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-base bg-gradient-to-r from-white via-sky-100 to-sky-400 bg-clip-text text-transparent leading-tight">
                        CentroAI
                      </h3>
                      <span className="text-[10px] bg-gradient-to-r from-sky-500/20 to-blue-500/20 text-sky-300 px-2 py-0.5 rounded-full font-medium border border-sky-400/30 flex items-center gap-1">
                        En línea
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-tight">
                      Asesor inteligente de Centronea
                    </p>
                  </div>
                </div>

              <div className="flex items-center gap-1 sm:gap-1.5">
                {/* Botón Lanzador CentroAI LIVE (Voz Pura Manos Libres) */}
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => setIsLiveOpen(true)}
                  className="relative flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-gradient-to-r from-red-600/30 via-rose-500/20 to-sky-500/30 border border-red-500/40 text-white text-xs font-bold shadow-md shadow-red-500/10 hover:border-red-400 transition-all cursor-pointer mr-0.5"
                  title="Abrir CentroAI LIVE (Conversación por voz directa)"
                >
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                  </span>
                  <span className="tracking-wider bg-gradient-to-r from-white via-red-100 to-rose-200 bg-clip-text text-transparent">
                    LIVE
                  </span>
                </motion.button>

                <button
                  type="button"
                  onClick={() => setIsExpanded((prev) => !prev)}
                  title={isExpanded ? 'Restaurar tamaño normal' : 'Agrandar pantalla'}
                  aria-label={isExpanded ? 'Restaurar tamaño normal' : 'Agrandar pantalla'}
                  className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition active:scale-95"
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
                  className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition active:scale-95"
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
            <div className="relative flex-1 min-h-0 flex flex-col">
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
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce [animation-delay:0.15s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:0.3s]" />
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
                  <div className="pt-2 space-y-2.5">
                    {/* Tarjeta Prominente CentroAI LIVE */}
                    <button
                      type="button"
                      onClick={() => setIsLiveOpen(true)}
                      className="w-full flex items-center justify-between p-3 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950/80 to-slate-900 border border-sky-500/30 hover:border-sky-400/70 shadow-lg group transition-all text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative flex items-center justify-center w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-400">
                          <Radio className="w-4 h-4 text-sky-400 animate-pulse" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white group-hover:text-sky-300 transition-colors">
                              Hablar con CentroAI LIVE
                            </span>
                            <span className="text-[10px] uppercase font-extrabold tracking-wider px-1.5 py-0.2 rounded-full bg-red-500/20 text-red-400 border border-red-500/30">
                              Voz Manos Libres
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 font-medium">
                            Charlá en directo con voz ultra-realista sin tener que escribir
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-sky-400 group-hover:translate-x-1 transition-transform shrink-0" />
                    </button>

                    <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1 flex items-center gap-1.5 pt-1">
                      <HelpCircle className="w-3.5 h-3.5 text-sky-500" />
                      Consultas frecuentes para CentroAI:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {SUGGESTIONS.map((item, idx) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={idx}
                            onClick={() => handleSendMessage(item.prompt)}
                            className="flex items-center gap-2 text-left text-xs bg-white dark:bg-slate-900 hover:bg-sky-50/70 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2.5 transition-all shadow-xs hover:border-sky-300 dark:hover:border-sky-500/40 group cursor-pointer"
                          >
                            <Icon className="w-4 h-4 text-sky-500 group-hover:scale-110 transition-transform shrink-0" />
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
                    className="absolute bottom-3 right-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/90 dark:bg-slate-800/90 text-white shadow-lg border border-slate-700/60 text-xs backdrop-blur-md hover:bg-sky-600 dark:hover:bg-sky-600 transition-colors shadow-sky-950/30 active:scale-95 cursor-pointer"
                    aria-label="Ir al último mensaje"
                    title="Ir al último mensaje"
                  >
                    <ArrowDown className="w-3.5 h-3.5 text-sky-400" />
                    <span className="font-medium">Abajo</span>
                    {isLoading && (
                      <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping" />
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
                  <span className="text-[10px] text-rose-500/80 font-medium">Tocá la flechita para enviar</span>
                </motion.div>
              )}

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

              {voiceError && !isVoiceErrorDismissed && !isListening && !isVoiceProcessing && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="p-3.5 bg-amber-500/10 dark:bg-amber-500/15 border-t border-amber-500/30 text-xs overflow-hidden"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="flex-1 space-y-1">
                      <p className="font-bold text-slate-900 dark:text-white">
                        Micrófono bloqueado en tu navegador
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        Para habilitarlo y dictar tus consultas:
                      </p>
                      <ol className="list-decimal list-inside text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 font-medium">
                        <li>Hacé clic en el ícono del <strong>candado</strong> (o controles de sitio) al lado de la URL arriba.</li>
                        <li>Cambiá <strong>Micrófono</strong> a <strong>Permitir</strong>.</li>
                        <li>Recargá la página para empezar a hablar.</li>
                      </ol>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsVoiceErrorDismissed(true);
                        if (typeof setVoiceError === 'function') {
                          setVoiceError('');
                        }
                      }}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg transition shrink-0"
                      title="Cerrar aviso"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Input para CentroAI */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (isLoading) {
                  cancelResponse();
                  return;
                }
                if (isListening) {
                  // Si estaba grabando, detiene y envía automáticamente al obtener la transcripción
                  stopListening(true);
                  return;
                }
                handleSendMessage();
              }}
              className="p-2.5 sm:p-3 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 sm:gap-2"
            >
              {/* Botón de Micrófono / Grabación de Voz */}
              {isVoiceSupported && (
                <button
                  type="button"
                  onClick={() => {
                    setIsVoiceErrorDismissed(false);
                    if (isListening) {
                      stopListening(false);
                    } else {
                      startListening(input);
                    }
                  }}
                  disabled={isLoading || isVoiceProcessing}
                  title={isListening ? 'Cancelar dictado' : 'Hablar por micrófono con CentroAI'}
                  aria-label={isListening ? 'Cancelar dictado' : 'Hablar por micrófono con CentroAI'}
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
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  isLoading
                    ? 'CentroAI está respondiendo... (tocá el botón para cancelar)'
                    : isListening
                    ? 'Escuchando... hablá y tocá la flechita para enviar'
                    : isVoiceProcessing
                    ? 'Transcribiendo tu voz...'
                    : 'Preguntale a CentroAI sobre autos, cuotas...'
                }
                disabled={isLoading || isVoiceProcessing}
                className={`flex-1 bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 rounded-xl px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 border border-transparent disabled:opacity-50 transition ${
                  isListening ? 'border-rose-400/40 bg-rose-50/20 dark:bg-rose-950/20' : ''
                }`}
              />

              {/* Botón de Enviar O Cancelar Respuesta según el estado de carga */}
              {isLoading ? (
                <button
                  type="button"
                  onClick={cancelResponse}
                  className="p-2.5 rounded-xl transition-all shadow-md flex items-center justify-center shrink-0 bg-slate-900 hover:bg-rose-600 text-white dark:bg-slate-800 dark:hover:bg-rose-600 ring-2 ring-rose-500/50 hover:ring-rose-500 shadow-rose-900/20 active:scale-95 group focus:outline-none focus:ring-2 focus:ring-rose-400"
                  aria-label="Cancelar respuesta de CentroAI"
                  title="Cancelar respuesta (detener generación)"
                >
                  <Square className="w-3.5 h-3.5 fill-rose-400 text-rose-400 group-hover:fill-white group-hover:text-white transition-colors" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={(!input?.trim() && !isListening) || isVoiceProcessing}
                  className={`p-2.5 rounded-xl transition-all shadow-md flex items-center justify-center shrink-0 active:scale-95 ${
                    isListening
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white ring-2 ring-emerald-400/40 shadow-emerald-600/30 animate-pulse'
                      : 'bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white disabled:opacity-40 shadow-sky-600/20'
                  }`}
                  aria-label={isListening ? 'Terminar y enviar mensaje de voz' : 'Enviar a CentroAI'}
                  title={isListening ? 'Terminar y enviar mensaje de voz' : 'Enviar a CentroAI'}
                >
                  <Send className="w-4 h-4" />
                </button>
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
