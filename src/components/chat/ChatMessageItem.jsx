import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, RotateCcw } from 'lucide-react';
import MiguelWhatsAppButton from '../MiguelWhatsAppButton.jsx';
import { cleanChatMarkdown } from '../../lib/chatMarkdownCleaner.js';

/**
 * Renderizador de Markdown simple para links, WhatsApp y negrita.
 * Función pura y reutilizable para el contenido de los mensajes.
 */
export const renderMessageContent = (content, setIsOpen, messages = null, activeCar = null) => {
  if (!content) return null;

  const sanitizedContent = cleanChatMarkdown(content);
  const lines = sanitizedContent.split('\n');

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
        let explicitRef = '';
        if (linkUrl.startsWith('http')) {
          customUrl = linkUrl;
        } else if (linkUrl.includes('?')) {
          try {
            const query = linkUrl.split('?')[1];
            const searchParams = new URLSearchParams(query);
            explicitRef =
              searchParams.get('ref') ||
              searchParams.get('context') ||
              searchParams.get('tema') ||
              searchParams.get('text') ||
              '';
          } catch {
            explicitRef = '';
          }
        }

        const isGenericLabel =
          /^hablar con miguel/i.test(linkText.trim()) ||
          /^consultar por whatsapp/i.test(linkText.trim()) ||
          /^whatsapp/i.test(linkText.trim());

        parts.push(
          <MiguelWhatsAppButton
            key={`${lineIdx}-${matchStart}`}
            customUrl={customUrl}
            explicitRef={explicitRef}
            customText={!isGenericLabel ? linkText : undefined}
            messages={messages}
            activeCar={activeCar}
          />
        );
      } else if (isInternalCar) {
        parts.push(
          <Link
            key={`${lineIdx}-${matchStart}`}
            to={linkUrl}
            onClick={() => setIsOpen?.(false)}
            className="inline-flex items-center gap-1.5 my-0.5 px-2.5 py-1 rounded-lg bg-accent-500/10 hover:bg-accent-500/20 text-accent-600 dark:text-accent-400 font-semibold border border-accent-500/20 transition-all hover:scale-[1.02]"
          >
            <span>{linkText}</span>
            <ArrowRight className="w-3.5 h-3.5 text-accent-500 inline" />
          </Link>
        );
      } else if (/^https?:\/\//i.test(linkUrl.trim())) {
        parts.push(
          <a
            key={`${lineIdx}-${matchStart}`}
            href={linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-accent-600 dark:text-accent-400 underline font-semibold hover:text-accent-700"
          >
            {linkText}
            <ExternalLink className="w-3 h-3 inline" />
          </a>
        );
      } else {
        parts.push(linkText);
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
      <div key={lineIdx} className={lineIdx > 0 ? 'mt-2' : ''}>
        {formattedParts}
      </div>
    );
  });
};

/**
 * ChatMessageItem - Componente Atómico de Mensaje (SRP).
 * Responsabilidad Única: Renderizar una burbuja individual de mensaje y su opción de reintento.
 */
const ChatMessageItem = React.memo(function ChatMessageItem({
  message,
  isUser,
  isLast,
  isLoading,
  messagesLength,
  onRegenerate,
  onCloseChat,
  activeCar = null,
  messages = null,
}) {
  if (!isUser && !message.content) return null;

  return (
    <div
      className={`flex items-start ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} max-w-[92%] sm:max-w-[85%]`}>
        <div
          className={`rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-xs sm:shadow-sm text-xs sm:text-sm ${
            isUser
              ? 'bg-gradient-to-r from-accent-600 to-amber-600 dark:from-accent-500 dark:to-amber-600 text-white shadow-accent-600/20 rounded-br-xs'
              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-800 rounded-bl-xs leading-relaxed'
          }`}
        >
          {renderMessageContent(message.content, onCloseChat, messages, activeCar)}
        </div>

        {/* Botón para volver a generar la respuesta o reintentar consulta */}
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

export default ChatMessageItem;
