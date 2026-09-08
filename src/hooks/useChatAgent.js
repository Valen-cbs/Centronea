import { useState, useRef, useEffect, useCallback } from 'react';
import { chatApi } from '../lib/apiClient.js';
import { useChatScroll } from './useChatScroll.js';

export const INITIAL_MESSAGE = {
  id: 'init-1',
  role: 'assistant',
  content: '¡Hola! Soy **CentroAI** 🚗🤖 ¿En qué vehículo o consulta te puedo orientar hoy?',
};

export function useChatAgent(isOpen) {
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorFallback, setErrorFallback] = useState(false);
  
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const readerRef = useRef(null);
  const isStreamingRef = useRef(false);
  const rafIdRef = useRef(null);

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

  // Enfocar input al abrir ÚNICAMENTE en desktop (evita desplegar el teclado en móviles)
  useEffect(() => {
    if (isOpen && typeof window !== 'undefined' && window.innerWidth >= 768) {
      setTimeout(() => inputRef.current?.focus(), 250);
    }
  }, [isOpen]);

  // Cancelar cualquier petición y streaming al desmontar el componente
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (readerRef.current) {
        try {
          readerRef.current.cancel();
        } catch (_) {}
      }
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  const cancelResponse = useCallback(() => {
    // 1. Abortar la petición HTTP y cancelar el lector de streaming
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (readerRef.current) {
      try {
        readerRef.current.cancel();
      } catch (_) {}
      readerRef.current = null;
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

  const streamAssistantResponse = async (historyMessages) => {
    // Si había una petición previa en vuelo, cancelarla
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (readerRef.current) {
      try {
        readerRef.current.cancel();
      } catch (_) {}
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
    const assistantMsg = { id: assistantMsgId, role: 'assistant', content: '' };
    setMessages([...historyMessages, assistantMsg]);

    try {
      const apiMessages = historyMessages
        .filter((m) => m.id !== 'init-1')
        .map((m) => ({ role: m.role, content: m.content }));

      const response = await chatApi.streamChat({
        messages: apiMessages,
        sessionId: 'web-session',
        signal: controller.signal,
      });

      const reader = response.body.getReader();
      readerRef.current = reader;
      const decoder = new TextDecoder();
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

      while (true) {
        if (controller.signal.aborted) {
          try {
            await reader.cancel();
          } catch (_) {}
          break;
        }

        const { value, done } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        streamedText += chunk;

        if (!controller.signal.aborted) {
          scheduleUpdate();
        }
      }

      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }

      // Aseguramos que la totalidad del texto quede persistida en el estado final
      if (!controller.signal.aborted) {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, content: streamedText } : m))
        );
      }
    } catch (err) {
      if (err.name === 'AbortError' || controller.signal.aborted) {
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
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        readerRef.current = null;
        setIsLoading(false);
        isStreamingRef.current = false;
      }
    }
  };

  const handleSendMessage = useCallback(async (textToSend) => {
    const isDirectText = typeof textToSend === 'string' && textToSend.trim() !== '';
    const text = (isDirectText ? textToSend : input || '').trim();
    if (!text || isLoading) return;

    setInput('');
    isAutoScrollActiveRef.current = true;
    setShowScrollBottom(false);

    const userMsg = { id: `user-${Date.now()}`, role: 'user', content: text };
    await streamAssistantResponse([...messages, userMsg]);
  }, [input, isLoading, messages]);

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
  }, [isLoading, messages]);

  const resetChat = useCallback(() => {
    // Detener y abortar inmediatamente cualquier prompt o streaming en vuelo
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (readerRef.current) {
      try {
        readerRef.current.cancel();
      } catch (_) {}
      readerRef.current = null;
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
    setMessages([INITIAL_MESSAGE]);
    setInput('');
  }, []);

  return {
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
    cancelResponse,
  };
}
