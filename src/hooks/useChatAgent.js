import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';

export const INITIAL_MESSAGE = {
  id: 'init-1',
  role: 'assistant',
  content: '¡Hola! Soy **CentroAI**, tu asesor comercial virtual en Centronea 🚗🤖.\n\nEstoy acá para ayudarte a elegir tu próximo vehículo, consultar financiación en cuotas fijas o resolver cualquier duda técnica de nuestro catálogo. ¿En qué te puedo orientar hoy?',
};

export function useChatAgent(isOpen) {
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorFallback, setErrorFallback] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  
  const messagesContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const readerRef = useRef(null);
  const isStreamingRef = useRef(false);
  const isAutoScrollActiveRef = useRef(true);
  const isProgrammaticScrollRef = useRef(false);
  const programmaticScrollTimerRef = useRef(null);
  const rafIdRef = useRef(null);
  const prevIsOpenRef = useRef(isOpen);

  // Scrollear al fondo de forma controlada (instantáneo durante streaming, suave para acciones discretas de usuario)
  const scrollToBottom = useCallback((smooth = true) => {
    const container = messagesContainerRef.current;
    if (!container) return;

    isAutoScrollActiveRef.current = true;
    setShowScrollBottom(false);

    if (smooth) {
      isProgrammaticScrollRef.current = true;
      if (programmaticScrollTimerRef.current) {
        clearTimeout(programmaticScrollTimerRef.current);
      }
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth',
      });
      programmaticScrollTimerRef.current = setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 400);
    } else {
      isProgrammaticScrollRef.current = false;
      container.scrollTop = container.scrollHeight;
    }
  }, []);

  // Detector de scroll manual del usuario (para no forzar el scroll si el usuario subió voluntariamente a leer)
  const handleScroll = useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;

    // Si estamos en medio de un scroll programático suave hacia el fondo, ignoramos la animación intermedia
    if (isProgrammaticScrollRef.current) {
      if (distanceFromBottom <= 15) {
        isProgrammaticScrollRef.current = false;
      }
      return;
    }

    const isNearBottom = distanceFromBottom <= 70;
    isAutoScrollActiveRef.current = isNearBottom;
    setShowScrollBottom(!isNearBottom);
  }, []);

  const handleUserWheelOrTouch = useCallback(() => {
    if (isProgrammaticScrollRef.current) {
      isProgrammaticScrollRef.current = false;
    }
  }, []);

  // Salto instantáneo al fondo al abrir el chat (sin animación de 500ms que retrasa la vista)
  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      isAutoScrollActiveRef.current = true;
      setShowScrollBottom(false);
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
      }
      const timer = setTimeout(() => {
        if (messagesContainerRef.current) {
          messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
        }
      }, 50);
      return () => clearTimeout(timer);
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen]);

  // Auto-scroll sincronizado con las mutaciones del DOM antes de pintar
  useLayoutEffect(() => {
    if (!isOpen) return;
    const container = messagesContainerRef.current;
    if (!container) return;

    if (isAutoScrollActiveRef.current) {
      if (isStreamingRef.current) {
        // Fijación instantánea al fondo durante streaming continuo:
        // Evita que cada nuevo chunk aborte la animación previa de 'smooth',
        // eliminando por completo el efecto de tironeo, lag y que "le cueste bajar".
        container.scrollTop = container.scrollHeight;
      } else {
        // Scroll fluido únicamente para eventos discretos (ej: envío de mensaje del usuario)
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth',
        });
      }
    }
  }, [messages, isLoading, isOpen]);

  // Enfocar input al abrir ÚNICAMENTE en desktop (evita desplegar el teclado en móviles)
  useEffect(() => {
    if (isOpen && typeof window !== 'undefined' && window.innerWidth >= 768) {
      setTimeout(() => inputRef.current?.focus(), 250);
    }
  }, [isOpen]);

  // Cancelar cualquier petición y timers al desmontar el componente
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
      if (programmaticScrollTimerRef.current) {
        clearTimeout(programmaticScrollTimerRef.current);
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

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiMessages,
          sessionId: 'web-session',
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Error al conectar con CentroAI.');
      }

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
