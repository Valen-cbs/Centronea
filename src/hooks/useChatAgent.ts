import type { ActiveCar } from '../lib/activeCarContext.js';
import type { ChatMessage } from '../types/domain.js';
import { readTextStream } from '../services/textStream.js';
import { useState, useRef, useEffect, useCallback } from 'react';
import { chatApi } from '../lib/apiClient.js';
import {
  getChatSessionMessages,
  saveChatSessionMessages,
  clearChatSessionMessages,
} from '../lib/chatContextExtractor.js';
import { generateContextualGreeting } from '../lib/activeCarContext.js';
import { CHAT_CONTEXT_MESSAGES, MAX_CHAT_MESSAGE_LENGTH } from '../../shared/chatLimits.js';

const messageLimitLabel = new Intl.NumberFormat('es-AR').format(MAX_CHAT_MESSAGE_LENGTH);

export const INITIAL_MESSAGE: ChatMessage = {
  id: 'init-1',
  role: 'assistant',
  content: '¡Hola! Soy **CentroAI** ¿En qué vehículo o consulta te puedo orientar hoy?',
};

// Muestra el primer fragmento en cuanto llega y reparte las ráfagas grandes entre cuadros.
async function revealChatReply(response: Response, signal: AbortSignal, show: (content: string) => void) {
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let received = '';
  let cursor = 0;
  let frame: number | undefined;
  let finish = () => {};
  const done = new Promise<void>(resolve => { finish = resolve; });
  let ended = false;

  const stop = () => {
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    frame = undefined;
    finish();
  };

  const reveal = () => {
    frame = undefined;
    const remaining = received.length - cursor;
    if (remaining > 0) {
      const step = reduceMotion || document.hidden ? remaining : Math.max(36, Math.ceil(remaining / 6));
      let end = Math.min(received.length, cursor + step);
      // No partir un carácter UTF-16 ni añadir pausas a los fragmentos cortos del proveedor.
      if (/[\uD800-\uDBFF]/u.test(received.charAt(end - 1))) end++;
      cursor = end;
      show(received.slice(0, cursor));
    }
    if (cursor < received.length) frame = window.requestAnimationFrame(reveal);
    else if (ended) finish();
  };

  const flushInBackground = () => {
    if (!document.hidden || frame === undefined) return;
    window.cancelAnimationFrame(frame);
    reveal();
  };

  signal.addEventListener('abort', stop, { once: true });
  document.addEventListener('visibilitychange', flushInBackground);
  try {
    for await (const chunk of readTextStream(response, signal)) {
      received += chunk;
      if (frame !== undefined) continue;
      if (!cursor || document.hidden) reveal();
      else frame = window.requestAnimationFrame(reveal);
    }
    if (!received.trim()) throw new Error('CentroAI devolvió una respuesta vacía.');
    ended = true;
    if (frame !== undefined) await done;
  } finally {
    stop();
    document.removeEventListener('visibilitychange', flushInBackground);
    signal.removeEventListener('abort', stop);
  }
}

export function useChatAgent(activeCar: ActiveCar | null = null) {
  const activeCarRef = useRef(activeCar);
  useEffect(() => {
    activeCarRef.current = activeCar;
  }, [activeCar]);

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = getChatSessionMessages();
    return saved && saved.length > 0
      ? saved
      : [
          {
            id: 'init-1',
            role: 'assistant',
            content: generateContextualGreeting(activeCar),
          },
        ];
  });

  // Si aún no inició la conversación (solo el mensaje de bienvenida), adaptar el saludo al auto que está viendo
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'init-1') {
        const contextualContent = generateContextualGreeting(activeCar);
        if (prev[0].content !== contextualContent) {
          return [{ id: 'init-1', role: 'assistant', content: contextualContent }];
        }
      }
      return prev;
    });
  }, [activeCar]);

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorFallback, setErrorFallback] = useState(false);
  const inputError = input.trim().length > MAX_CHAT_MESSAGE_LENGTH ? `Usá hasta ${messageLimitLabel} caracteres por mensaje.` : '';
  
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Cancelar cualquier petición y streaming al desmontar el componente
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Guardar la respuesta al completar o cancelar, fuera de las actualizaciones por frame.
  useEffect(() => {
    if (!isLoading && messages.length > 1) {
      saveChatSessionMessages(messages);
    }
  }, [isLoading, messages]);

  const cancelResponse = useCallback(() => {
    // 1. Abortar la petición HTTP y cancelar el lector de streaming
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    // 2. Parar estado de carga inmediatamente
    setIsLoading(false);

    // 3. Si el último mensaje es del asistente sin contenido (estaba "pensando"), removerlo
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === 'assistant' && !last.content) {
        return prev.slice(0, -1);
      }
      return prev;
    });

    // 4. Volver a enfocar el input para comodidad del usuario
    setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, 50);
  }, []);

  const streamAssistantResponse = useCallback(async (historyMessages: ChatMessage[], inputMode?: 'voice') => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setErrorFallback(false);

    const assistantMsgId = `asst-${Date.now()}`;
    const assistantMsg: ChatMessage = { id: assistantMsgId, role: 'assistant', content: '' };
    setMessages([...historyMessages, assistantMsg]);

    try {
      const apiMessages = historyMessages
        .flatMap(({ id, role, content }) => id !== 'init-1' && role !== 'system' && content.trim()
          ? [{ role, content: content.slice(0, MAX_CHAT_MESSAGE_LENGTH) }] : [])
        .slice(-CHAT_CONTEXT_MESSAGES);

      const request = chatApi.streamChat({
        messages: apiMessages,
        sessionId: 'web-session',
        currentCarId: activeCarRef.current?.id || undefined,
        signal: controller.signal,
        ...(inputMode && { inputMode }),
      });
      saveChatSessionMessages(historyMessages);
      const response = await request;
      if (controller.signal.aborted) return;

      await revealChatReply(response, controller.signal, content => {
        setMessages(prev => prev.map(message => message.id === assistantMsgId ? { ...message, content } : message));
      });
    } catch (err) {
      if (controller.signal.aborted || (typeof err === 'object' && err !== null && 'name' in err && err.name === 'AbortError')) {
        return;
      }
      console.error('[CentroAI Error]:', err);
      setErrorFallback(true);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content:
                  m.content || 'No pude completar la respuesta. Podés consultar por WhatsApp con nuestro equipo.',
              }
            : m
        )
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsLoading(false);
      }
    }
  }, []);

  const handleSendMessage = useCallback(async (textToSend = '', inputMode?: 'voice') => {
    const isDirectText = typeof textToSend === 'string' && textToSend.trim() !== '';
    const text = (isDirectText ? textToSend : input || '').trim();
    if (!text || abortControllerRef.current) return;
    if (text.length > MAX_CHAT_MESSAGE_LENGTH) {
      if (isDirectText) setInput(text);
      return;
    }

    setInput('');

    const userMsg: ChatMessage = { id: `user-${Date.now()}`, role: 'user', content: text };
    await streamAssistantResponse([...messages, userMsg], inputMode);
  }, [input, messages, streamAssistantResponse]);

  const resetChat = useCallback(() => {
    // Detener y abortar inmediatamente cualquier prompt o streaming en vuelo
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
    setErrorFallback(false);
    clearChatSessionMessages();
    setMessages([
      {
        id: 'init-1',
        role: 'assistant',
        content: generateContextualGreeting(activeCarRef.current),
      },
    ]);
    setInput('');
  }, []);

  return {
    messages,
    input,
    inputError,
    setInput,
    isLoading,
    errorFallback,
    inputRef,
    handleSendMessage,
    resetChat,
    cancelResponse,
  };
}
