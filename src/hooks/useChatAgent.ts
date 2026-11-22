import type { ActiveCar } from '../lib/activeCarContext.js';
import type { ChatMessage } from '../types/domain.js';
import { readTextStream } from '../services/textStream.js';
import { useState, useRef, useEffect, useCallback } from 'react';
import { chatApi } from '../lib/apiClient.js';
import { useChatScroll } from './useChatScroll.js';
import {
  getChatSessionMessages,
  saveChatSessionMessages,
  clearChatSessionMessages,
} from '../lib/chatContextExtractor.js';
import { generateContextualGreeting } from '../lib/activeCarContext.js';
import { MAX_CHAT_MESSAGE_LENGTH } from '../../shared/chatLimits.js';

const messageLimitLabel = new Intl.NumberFormat('es-AR').format(MAX_CHAT_MESSAGE_LENGTH);

export const INITIAL_MESSAGE: ChatMessage = {
  id: 'init-1',
  role: 'assistant',
  content: '¡Hola! Soy **CentroAI** ¿En qué vehículo o consulta te puedo orientar hoy?',
};

export function useChatAgent(isOpen: boolean, activeCar: ActiveCar | null = null) {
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
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isStreamingRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);

  // Delegación de desplazamiento del DOM a useChatScroll (SOLID: SRP)
  const {
    messagesContainerRef,
    showScrollBottom,
    setShowScrollBottom,
    isAutoScrollActiveRef,
    scrollToBottom,
    handleScroll,
    handleUserWheelOrTouch,
  } = useChatScroll({
    isOpen,
    messages,
    isLoading,
    isStreaming: isStreamingRef,
  });

  // Cancelar cualquier petición y streaming al desmontar el componente
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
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
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    // 2. Parar estado de carga inmediatamente
    setIsLoading(false);
    isStreamingRef.current = false;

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
      inputRef.current?.focus();
    }, 50);
  }, []);

  const streamAssistantResponse = useCallback(async (historyMessages: ChatMessage[], inputMode?: 'voice') => {
    // Si había una petición previa en vuelo, cancelarla
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setErrorFallback(false);
    isStreamingRef.current = false;
    isAutoScrollActiveRef.current = true;
    setShowScrollBottom(false);

    const assistantMsgId = `asst-${Date.now()}`;
    const assistantMsg: ChatMessage = { id: assistantMsgId, role: 'assistant', content: '' };
    setMessages([...historyMessages, assistantMsg]);
    saveChatSessionMessages(historyMessages);

    try {
      const apiMessages = historyMessages
        .filter((m) => m.id !== 'init-1')
        .map((m) => ({ role: m.role, content: m.content }));

      const response = await chatApi.streamChat({
        messages: apiMessages,
        sessionId: 'web-session',
        currentCarId: activeCarRef.current?.id || undefined,
        signal: controller.signal,
        ...(inputMode && { inputMode }),
      });
      if (controller.signal.aborted) return;

      let streamedText = '';
      let lastRenderedText = '';
      isStreamingRef.current = true;

      // Throttle de renderizado vía requestAnimationFrame:
      // Agrupa micro-fragmentos HTTP por cuadro de animación (60/120 FPS)
      // para no saturar el ciclo de render de React y permitir que el scroll sea fluido.
      const scheduleUpdate = () => {
        if (rafIdRef.current) return;
        rafIdRef.current = requestAnimationFrame(() => {
          rafIdRef.current = null;
          if (controller.signal.aborted) return;
          if (streamedText !== lastRenderedText) {
            lastRenderedText = streamedText;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantMsgId ? { ...m, content: streamedText } : m))
            );
          }
        });
      };

      for await (const chunk of readTextStream(response, controller.signal)) {
        streamedText += chunk;
        scheduleUpdate();
      }

      // Aseguramos que la totalidad del texto quede persistida en el estado final
      if (!controller.signal.aborted) {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, content: streamedText } : m))
        );
      }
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
                  'En este momento no pude completar la respuesta técnica. Por favor, hacé clic en el botón de WhatsApp abajo para hablar directamente con nuestro equipo de ventas humano.',
              }
            : m
        )
      );
    } finally {
      if (abortControllerRef.current === controller) {
        if (rafIdRef.current) {
          cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
        abortControllerRef.current = null;
        setIsLoading(false);
        isStreamingRef.current = false;
      }
    }
  }, [setShowScrollBottom, isAutoScrollActiveRef]);

  const handleSendMessage = useCallback(async (textToSend = '', inputMode?: 'voice') => {
    const isDirectText = typeof textToSend === 'string' && textToSend.trim() !== '';
    const text = (isDirectText ? textToSend : input || '').trim();
    if (!text || isLoading) return;
    if (text.length > MAX_CHAT_MESSAGE_LENGTH) {
      if (isDirectText) setInput(text);
      return;
    }

    setInput('');
    isAutoScrollActiveRef.current = true;
    setShowScrollBottom(false);

    const userMsg: ChatMessage = { id: `user-${Date.now()}`, role: 'user', content: text };
    await streamAssistantResponse([...messages, userMsg], inputMode);
  }, [input, isLoading, messages, setShowScrollBottom, streamAssistantResponse, isAutoScrollActiveRef]);

  const regenerateLastResponse = useCallback(async () => {
    if (isLoading || messages.length < 2) return;
    
    // Buscar el último mensaje del usuario
    let lastUserIndex = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        lastUserIndex = i;
        break;
      }
    }
    if (lastUserIndex === -1) return;

    isAutoScrollActiveRef.current = true;
    setShowScrollBottom(false);

    // Descartar la última respuesta del asistente y re-ejecutar desde el último mensaje de usuario
    const historyUntilUser = messages.slice(0, lastUserIndex + 1);
    await streamAssistantResponse(historyUntilUser);
  }, [isLoading, messages, setShowScrollBottom, streamAssistantResponse, isAutoScrollActiveRef]);

  const resetChat = useCallback(() => {
    // Detener y abortar inmediatamente cualquier prompt o streaming en vuelo
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    setIsLoading(false);
    isStreamingRef.current = false;
    isAutoScrollActiveRef.current = true;
    setShowScrollBottom(false);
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
  }, [setShowScrollBottom, isAutoScrollActiveRef]);

  return {
    messages,
    input,
    inputError,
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
    cancelResponse,
  };
}
