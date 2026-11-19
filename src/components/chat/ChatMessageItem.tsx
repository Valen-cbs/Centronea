import type { ReactNode } from 'react';
import type { ActiveCar } from '../../lib/activeCarContext.js';
import type { ChatMessage } from '../../types/domain.js';
import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, RotateCcw } from 'lucide-react';
import MiguelWhatsAppButton from '../MiguelWhatsAppButton.jsx';
import { cleanChatMarkdown } from '../../lib/chatMarkdownCleaner.js';
import { getWhatsAppReference } from '../../lib/chatContactLink.js';

/**
 * Renderizador de Markdown simple para links, WhatsApp y negrita.
 * Función pura y reutilizable para el contenido de los mensajes.
 */
export const renderMessageContent = (content: string, setIsOpen?: (open: boolean) => void, messages: ChatMessage[] | null = null, activeCar: ActiveCar | null = null) => {
  if (!content) return null;

  const sanitizedContent = cleanChatMarkdown(content);
  const lines = sanitizedContent.split('\n');

  return lines.map((line, lineIdx) => {
    if (!line.trim()) {
      return <div key={lineIdx} className="h-2" />;
    }

    const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
    const parts: (string | ReactNode)[] = [];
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
      const explicitRef = getWhatsAppReference(linkUrl);

      if (explicitRef !== null) {
        const isGenericLabel =
          /^hablar con miguel/i.test(linkText.trim()) ||
          /^consultar por whatsapp/i.test(linkText.trim()) ||
          /^whatsapp/i.test(linkText.trim());

        parts.push(
          <MiguelWhatsAppButton
            key={`${lineIdx}-${matchStart}`}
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
            className="inline-flex max-w-full min-h-[38px] items-center gap-1.5 my-1 px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 font-medium transition-colors touch-manipulation"
          >
            <span>{linkText}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0 inline" />
          </Link>
        );
      } else if (/^https?:\/\//i.test(linkUrl.trim())) {
        parts.push(
          <a
            key={`${lineIdx}-${matchStart}`}
            href={linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-inherit underline underline-offset-4 font-medium"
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
            <strong key={`${lineIdx}-${pIdx}-${bIdx}`} className="font-semibold">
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
interface ChatMessageProps {
  message: ChatMessage; isUser?: boolean; isLast?: boolean; isLoading?: boolean; messagesLength?: number;
  onRegenerate?: () => void; onCloseChat?: () => void; activeCar?: ActiveCar | null; messages?: ChatMessage[] | null;
}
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
}: ChatMessageProps) {
  if (!isUser && !message.content) return null;

  if (message.id === 'init-1' && messagesLength === 1) {
    return (
      <div className="px-1 pt-1 pb-1 sm:pt-2">
        <p className="text-[10px] font-medium tracking-[0.18em] uppercase text-zinc-500 dark:text-zinc-400">Centronea Automotores</p>
        <h4 className="mt-2 text-[24px] sm:text-[26px] font-semibold leading-[1.15] tracking-[-0.04em] text-zinc-900 dark:text-zinc-100">
          ¿En qué te puedo ayudar?
        </h4>
        <div className="mt-3 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400 [overflow-wrap:anywhere]">
          {renderMessageContent(message.content, onCloseChat, messages, activeCar)}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex items-start ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} min-w-0 max-w-[94%] sm:max-w-[88%]`}>
        <div
          className={`min-w-0 max-w-full rounded-[20px] px-4 py-3 text-[14px] leading-relaxed [overflow-wrap:anywhere] ${
            isUser
              ? 'bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900 rounded-br-md'
              : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 rounded-bl-md'
          }`}
        >
          {renderMessageContent(message.content, onCloseChat, messages, activeCar)}
        </div>

        {/* Botón para volver a generar la respuesta o reintentar consulta */}
        {isLast && !isLoading && (messagesLength ?? 0) > 1 && (
          <button
            type="button"
            onClick={onRegenerate}
            title={isUser ? 'Reintentar esta consulta' : 'Volver a generar otra respuesta'}
            className={`mt-1 inline-flex min-h-[38px] items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition px-2 py-1 rounded-lg hover:bg-zinc-200/60 dark:hover:bg-zinc-800 touch-manipulation ${
              isUser ? 'mr-1' : 'ml-1'
            }`}
          >
            <RotateCcw className="w-3 h-3" />
            <span>{isUser ? 'Reintentar consulta' : 'Otra respuesta'}</span>
          </button>
        )}
      </div>
    </div>
  );
});

export default ChatMessageItem;
