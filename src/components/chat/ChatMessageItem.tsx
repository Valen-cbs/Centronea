import type { ReactNode } from 'react';
import type { ActiveCar } from '../../lib/activeCarContext.js';
import type { ChatMessage } from '../../types/domain.js';
import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink } from 'lucide-react';
import MiguelWhatsAppButton from '../MiguelWhatsAppButton.jsx';
import { cleanChatMarkdown } from '../../lib/chatMarkdownCleaner.js';
import { getWhatsAppReference } from '../../lib/chatContactLink.js';

// Solo las viñetas que empiezan con una ficha del catálogo se muestran como filas.
const vehicleListItem = /^\s*(?:[-*+•]|\d+[.)])\s+(?:\*\*\s*)?\[([^\]]+)\]\((\/auto\/[^\s)]+)\)(?:\s*\*\*)?\s*(.*)$/;

function renderInline(line: string, lineIdx: number, setIsOpen?: (open: boolean) => void, messages: ChatMessage[] | null = null, activeCar: ActiveCar | null = null) {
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

  return parts.map((part, pIdx) => {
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
}

export const renderMessageContent = (content: string, setIsOpen?: (open: boolean) => void, messages: ChatMessage[] | null = null, activeCar: ActiveCar | null = null) => {
  if (!content) return null;

  const lines = cleanChatMarkdown(content).split('\n');
  const blocks: ReactNode[] = [];
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    let vehicle = line.match(vehicleListItem);
    if (!vehicle) {
      blocks.push(line.trim()
        ? <div key={index} className={index > 0 ? 'mt-2' : ''}>{renderInline(line, index, setIsOpen, messages, activeCar)}</div>
        : <div key={index} className="h-2" />);
      continue;
    }

    const first = index;
    const rows: ReactNode[] = [];
    while (vehicle) {
      const [, name, href, suffix] = vehicle;
      const details = suffix.replace(/^(?:[-–—:]\s+|[-–—:]$)/, '');
      const mileage = details.match(/(\(\d[\d.,\s]*\s+km\))$/i)?.[0];
      rows.push(
        <li key={index} className="centroai-vehicle-row relative py-1.5 sm:py-2.5 sm:pr-7">
          <Link
            to={href}
            onClick={() => setIsOpen?.(false)}
            className="group block rounded-sm pr-5 leading-snug font-semibold sm:pr-0 text-zinc-900 after:absolute after:inset-0 hover:text-accent-700 focus-visible:underline dark:text-zinc-100 dark:hover:text-accent-400"
          >
            {name}
            <ArrowRight aria-hidden="true" className="absolute right-0 top-2 size-3.5 sm:top-3 sm:size-4 text-zinc-500 transition-colors group-hover:text-accent-700 dark:text-zinc-400 dark:group-hover:text-accent-400" />
          </Link>
          {details && (
            <div className="relative z-10 mt-0.5 text-xs leading-snug text-zinc-600 sm:text-sm dark:text-zinc-400">
              {renderInline(mileage ? details.slice(0, -mileage.length) : details, index, setIsOpen, messages, activeCar)}
              {mileage && <span className="whitespace-nowrap">{mileage}</span>}
            </div>
          )}
        </li>
      );
      let next = index + 1;
      while (next < lines.length && !lines[next].trim()) next++;
      vehicle = lines[next]?.match(vehicleListItem) ?? null;
      if (vehicle) index = next;
    }

    blocks.push(
      <ul key={first} aria-label="Vehículos del catálogo" className="my-2 divide-y divide-zinc-200/80 border-y border-zinc-200/80 dark:divide-zinc-800 dark:border-zinc-800">
        {rows}
      </ul>
    );
  }

  return blocks;
};

interface ChatMessageProps {
  message: ChatMessage;
  isWelcome?: boolean;
  isStreaming?: boolean;
  onCloseChat?: () => void;
  activeCar?: ActiveCar | null;
  messages?: ChatMessage[] | null;
}

const ChatMessageItem = React.memo(function ChatMessageItem({
  message,
  isWelcome,
  isStreaming,
  onCloseChat,
  activeCar = null,
  messages = null,
}: ChatMessageProps) {
  if (isWelcome) {
    return (
      <div className="px-1 pt-1 sm:pt-2">
        <h4 className="text-2xl font-semibold leading-tight tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-[26px]">
          ¿En qué te puedo ayudar?
        </h4>
        <div className="mt-2 text-[13px] leading-relaxed text-zinc-600 [overflow-wrap:anywhere] dark:text-zinc-400">
          {renderMessageContent(message.content, onCloseChat, messages, activeCar)}
        </div>
      </div>
    );
  }

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[88%] whitespace-pre-wrap rounded-[1.125rem] bg-zinc-100 px-3.5 py-2.5 text-[14px] leading-relaxed text-zinc-900 [overflow-wrap:anywhere] dark:bg-zinc-800 dark:text-zinc-100">
          <span className="sr-only">Vos: </span>{message.content}
        </div>
      </div>
    );
  }

  const content = isStreaming
    ? message.content.replace(/\[[^\]\n]*(?:\](?:\([^)\n]*)?)?$/, '').replace(/(?:^|\n)[ \t]*(?:[-*+•]|\d+[.)])[ \t]*$/, '')
    : message.content;
  if (!content && !isStreaming) return null;

  return (
    <div className="min-w-0 px-1 text-[14px] leading-[1.65] text-zinc-800 [overflow-wrap:anywhere] dark:text-zinc-200 sm:text-[15px]">
      {content.trim() ? (
        <>
          <span className="sr-only">CentroAI: </span>
          <div className="centroai-answer" data-streaming={isStreaming || undefined}>
            {renderMessageContent(content, onCloseChat, messages, activeCar)}
          </div>
        </>
      ) : (
        <div role="status" className="centroai-typing flex min-h-6 items-center gap-1.5">
          <span className="sr-only">CentroAI está escribiendo</span>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-600 dark:bg-accent-400" />
          <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-600 dark:bg-accent-400" />
          <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-600 dark:bg-accent-400" />
        </div>
      )}
    </div>
  );
});

export default ChatMessageItem;
