import { useState, useRef, useEffect } from 'react';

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
  
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const readerRef = useRef(null);

  // Auto-scroll al último mensaje
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  // Enfocar input al abrir ÚNICAMENTE en desktop (evita desplegar el teclado en móviles)
  useEffect(() => {
    if (isOpen && typeof window !== 'undefined' && window.innerWidth >= 768) {
      setTimeout(() => inputRef.current?.focus(), 250);
    }
  }, [isOpen]);

  // Cancelar cualquier petición al desmontar el componente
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
    };
  }, []);

  const cancelResponse = () => {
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

    // 2. Parar estado de carga inmediatamente
    setIsLoading(false);

    // 3. Si el último mensaje es del asistente sin contenido (estaba "pensando"), removerlo
    // Si ya tenía contenido parcial generado, preservamos lo escrito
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
  };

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

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setErrorFallback(false);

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
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMsgId ? { ...m, content: streamedText } : m))
          );
        }
      }
    } catch (err) {
      if (err.name === 'AbortError' || controller.signal.aborted) {
        // Cancelado intencionalmente por el usuario (botón cancelar o reiniciar)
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
        abortControllerRef.current = null;
        readerRef.current = null;
        setIsLoading(false);
      }
    }
  };

  const handleSendMessage = async (textToSend) => {
    const isDirectText = typeof textToSend === 'string' && textToSend.trim() !== '';
    const text = (isDirectText ? textToSend : input || '').trim();
    if (!text || isLoading) return;

    setInput('');

    const userMsg = { id: `user-${Date.now()}`, role: 'user', content: text };
    await streamAssistantResponse([...messages, userMsg]);
  };

  const regenerateLastResponse = async () => {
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

    // Descartar la última respuesta del asistente y re-ejecutar desde el último mensaje de usuario
    const historyUntilUser = messages.slice(0, lastUserIndex + 1);
    await streamAssistantResponse(historyUntilUser);
  };

  const resetChat = () => {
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
    setIsLoading(false);
    setErrorFallback(false);
    setMessages([INITIAL_MESSAGE]);
    setInput('');
  };

  return {
    messages,
    input,
    setInput,
    isLoading,
    errorFallback,
    messagesEndRef,
    inputRef,
    handleSendMessage,
    regenerateLastResponse,
    resetChat,
    cancelResponse,
  };
}
