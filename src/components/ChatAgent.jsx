import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Send, 
  Sparkles, 
  RotateCcw, 
  MessageCircle, 
  AlertCircle,
  Car,
  CreditCard,
  ShieldCheck,
  ArrowRight,
  HelpCircle,
  ExternalLink
} from 'lucide-react';
import { Link } from 'react-router-dom';
import CentroAIRobot from './CentroAIRobot.jsx';

const INITIAL_MESSAGE = {
  id: 'init-1',
  role: 'assistant',
  content: '¡Hola! Soy **CentroAI**, tu asesor comercial virtual en Centronea 🚗🤖 (actualmente en **Fase Beta**).\n\nEstoy en etapa de prueba y aprendizaje bajo la supervisión directa de **Miguel** y nuestro equipo. Puedo contarte sobre autos en stock, requisitos de financiación en cuotas fijas o garantía técnica. ¿En qué te puedo ayudar hoy?',
};

const SUGGESTIONS = [
  { label: 'Ver autos en stock', icon: Car, prompt: '¿Qué autos tienen disponibles en stock actualmente?' },
  { label: 'Opciones de financiación', icon: CreditCard, prompt: '¿Cómo funciona la financiación y qué anticipo se necesita?' },
  { label: 'Garantía y revisión', icon: ShieldCheck, prompt: '¿Qué garantía mecánica tienen los autos usados?' },
  { label: 'Quiero entregar mi usado', icon: RotateCcw, prompt: '¿Aceptan permutas o autos usados como parte de pago?' },
];

export default function ChatAgent() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorFallback, setErrorFallback] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  // Auto-scroll al último mensaje
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  // Enfocar input al abrir
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 250);
    }
  }, [isOpen]);

  const handleSendMessage = async (textToSend) => {
    const text = (textToSend || input).trim();
    if (!text || isLoading) return;

    setInput('');
    setErrorFallback(false);

    const userMsg = { id: `user-${Date.now()}`, role: 'user', content: text };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setIsLoading(true);

    const assistantMsgId = `asst-${Date.now()}`;
    const assistantMsg = { id: assistantMsgId, role: 'assistant', content: '' };
    setMessages((prev) => [...prev, assistantMsg]);

    try {
      const apiMessages = updatedMessages
        .filter((m) => m.id !== 'init-1')
        .map((m) => ({ role: m.role, content: m.content }));

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiMessages,
          sessionId: 'web-session',
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Error al conectar con CentroAI.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let streamedText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        streamedText += chunk;

        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, content: streamedText } : m))
        );
      }
    } catch (err) {
      console.error('[CentroAI Error]:', err);
      setErrorFallback(true);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content:
                  'En este momento no pude completar la respuesta técnica. Por favor, hacé clic en el botón de WhatsApp abajo para hablar directamente con nuestro equipo de ventas humano.',
              }
            : m
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  const resetChat = () => {
    setMessages([INITIAL_MESSAGE]);
    setErrorFallback(false);
  };

// Botón interactivo y llamativo para WhatsApp con Miguel (Titular)
function MiguelWhatsAppButton({ customText, customUrl }) {
  const defaultText = 'Hola Miguel, estuve consultando con CentroAI en la web de Centronea y me gustaría hacerte una consulta directa.';
  const href = customUrl || `https://wa.me/543624966677?text=${encodeURIComponent(customText || defaultText)}`;

  return (
    <div className="my-2.5 not-prose w-full">
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="group relative flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-600/25 hover:shadow-emerald-500/40 border border-emerald-400/40 transition-all transform hover:-translate-y-0.5 active:scale-[0.98]"
      >
        {/* Glow animado de fondo */}
        <span className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-500 opacity-40 blur-sm group-hover:opacity-75 transition duration-500 -z-10" />

        <div className="flex items-center gap-3">
          <div className="relative flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/20 backdrop-blur-md text-white shadow-inner group-hover:scale-105 transition-transform shrink-0">
            {/* Ícono oficial WhatsApp */}
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
              <path d="M12 2a9.9 9.9 0 0 0-8.5 15l-1.2 4.3 4.5-1.2A10 10 0 1 0 12 2Zm0 18.1a8 8 0 0 1-4.1-1.1l-.3-.2-2.7.7.7-2.6-.2-.3A8.2 8.2 0 1 1 12 20.1Zm4.4-6.1c-.2-.1-1.5-.8-1.7-.9-.2-.1-.4-.1-.6.1l-.8.9c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.1-.2 0-.4.1-.5l.6-.7c.1-.2.2-.4.1-.6l-.8-1.9c-.1-.3-.3-.3-.5-.3H8.4c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1 2.7a11 11 0 0 0 4.2 3.7c2.4.9 2.4.6 2.9.5.4 0 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.3-.2-.5-.3Z" />
            </svg>
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-300 rounded-full ring-2 ring-emerald-700 animate-pulse" />
          </div>

          <div className="flex flex-col text-left">
            <span className="text-xs sm:text-sm font-bold text-white leading-tight flex items-center gap-1.5">
              Hablar con Miguel
              <span className="text-[9px] sm:text-[10px] bg-white/25 px-1.5 py-0.2 rounded-full font-semibold uppercase tracking-wider">
                Titular
              </span>
            </span>
            <span className="text-[10px] sm:text-[11px] text-emerald-100 font-medium leading-tight mt-0.5">
              WhatsApp directo • Atención personalizada
            </span>
          </div>
        </div>

        <div className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-white/15 group-hover:bg-white/25 transition shrink-0">
          <ArrowRight className="w-4 h-4 text-white group-hover:translate-x-0.5 transition-transform" />
        </div>
      </a>
    </div>
  );
}

// Renderizador de Markdown simple para links, WhatsApp y negrita
const renderMessageContent = (content, setIsOpen) => {
  const lines = content.split('\n');

  return lines.map((line, lineIdx) => {
    const parts = [];
    let lastIdx = 0;
    const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
    let match;

    while ((match = linkRegex.exec(line)) !== null) {
      const [fullMatch, linkText, linkUrl] = match;
      const matchStart = match.index;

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

  return (
    <>
      {/* Botón Flotante Llamativo de CentroAI */}
      <div className="fixed bottom-4 sm:bottom-5 right-4 sm:right-5 z-40">
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setIsOpen((prev) => !prev)}
          className="relative flex items-center gap-2 sm:gap-3.5 pl-2 sm:pl-3 pr-3 sm:pr-5 py-2 sm:py-2.5 rounded-full bg-slate-900/90 dark:bg-slate-950/90 text-white shadow-2xl shadow-sky-600/30 border border-sky-400/30 backdrop-blur-xl group hover:border-sky-400/60 transition-all"
          aria-label="Abrir asistente virtual CentroAI"
        >
          {/* Anillo de resplandor animado */}
          <span className="absolute -inset-0.5 rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-blue-600 opacity-40 blur-sm group-hover:opacity-75 transition duration-500 -z-10" />

          {/* Personaje Robotito CentroAI */}
          <div className="relative flex items-center">
            <div className="sm:hidden flex">
              <CentroAIRobot size="sm" glow={true} />
            </div>
            <div className="hidden sm:flex">
              <CentroAIRobot size="md" glow={true} />
            </div>
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 sm:w-3 sm:h-3 bg-emerald-400 rounded-full ring-2 ring-slate-900 animate-pulse" />
          </div>

          <div className="flex flex-col text-left">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold bg-gradient-to-r from-sky-400 via-cyan-200 to-white bg-clip-text text-transparent">
                CentroAI
              </span>
              <span className="hidden sm:inline-block text-[10px] uppercase tracking-wider px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 font-semibold border border-amber-400/30">
                BETA
              </span>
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
            initial={{ opacity: 0, y: 35, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.94 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="fixed bottom-20 sm:bottom-24 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[440px] h-[480px] sm:h-[580px] max-h-[80vh] sm:max-h-[85vh] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden backdrop-blur-2xl"
          >
            {/* Cabecera Estética */}
            <div className="relative bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 px-5 py-4 text-white flex items-center justify-between border-b border-slate-800/80">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <CentroAIRobot size="sm" glow={true} />
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full ring-2 ring-slate-900" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base bg-gradient-to-r from-white via-sky-100 to-sky-400 bg-clip-text text-transparent leading-tight">
                      CentroAI
                    </h3>
                    <span className="text-[10px] bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-300 px-2 py-0.5 rounded-full font-medium border border-amber-400/30 flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                      Fase Beta
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-tight">
                    En desarrollo • Supervisado por Miguel
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={resetChat}
                  title="Reiniciar chat"
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Banner informativo de Fase Beta */}
            <div className="bg-amber-500/10 dark:bg-amber-500/5 border-b border-amber-500/20 px-4 py-1.5 flex items-center justify-between text-[11px] text-amber-800 dark:text-amber-300">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                <span><strong>Fase Beta:</strong> Respuestas en validación continua por Miguel.</span>
              </span>
              <span className="text-[10px] opacity-75 hidden sm:inline">Centronea v2</span>
            </div>

            {/* Mensajes */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3.5 bg-slate-50/60 dark:bg-slate-950/60 text-sm">
              {messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <div
                    key={m.id}
                    className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="shrink-0 mt-1">
                        <CentroAIRobot size="xs" glow={false} animated={false} />
                      </div>
                    )}

                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 shadow-sm ${
                        isUser
                          ? 'bg-gradient-to-r from-sky-600 to-blue-600 text-white rounded-br-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-800 rounded-bl-xs leading-relaxed'
                      }`}
                    >
                      {renderMessageContent(m.content, setIsOpen)}

                      {/* Si el mensaje del asistente sugiere hablar con Miguel pero el markdown no tuvo link explícito */}
                      {!isUser && 
                        !m.content.includes('whatsapp:') && 
                        !m.content.includes('wa.me') && 
                        (m.content.toLowerCase().includes('miguel') || (m.content.toLowerCase().includes('whatsapp') && !m.content.toLowerCase().includes('boton'))) && (
                          <MiguelWhatsAppButton />
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Indicador de escribiendo con estilo CentroAI */}
              {isLoading && messages[messages.length - 1]?.role === 'user' && (
                <div className="flex items-center gap-2.5 justify-start">
                  <div className="shrink-0">
                    <CentroAIRobot size="xs" glow={false} animated={true} />
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl rounded-bl-xs px-4 py-3 flex items-center gap-2 shadow-sm">
                    <span className="text-xs text-slate-400 font-medium mr-1">CentroAI está pensando</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce [animation-delay:0.15s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:0.3s]" />
                  </div>
                </div>
              )}

              {/* Sugerencias Rápidas de CentroAI */}
              {messages.length === 1 && (
                <div className="pt-2 space-y-2">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1 flex items-center gap-1.5">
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
                          className="flex items-center gap-2 text-left text-xs bg-white dark:bg-slate-900 hover:bg-sky-50/70 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2.5 transition-all shadow-xs hover:border-sky-300 dark:hover:border-sky-500/40 group"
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

            {/* Input para CentroAI */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="p-3 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Preguntale a CentroAI sobre autos, cuotas..."
                disabled={isLoading}
                className="flex-1 bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 rounded-xl px-4 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 border border-transparent disabled:opacity-50 transition"
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="p-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-40 text-white transition shadow-md shadow-sky-600/20 flex items-center justify-center shrink-0"
                aria-label="Enviar a CentroAI"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
