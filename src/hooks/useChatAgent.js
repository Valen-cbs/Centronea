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

  const streamAssistantResponse = async (historyMessages) => {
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

  const handleSendMessage = async (textToSend) => {
    const isDirectText = typeof textToSend === 'string' && textToSend.trim() !== '';
    const text = (isDirectText ? textToSend : input || '').trim();
    if (!text || isLoading) return;

    if (!isDirectText) {
      setInput('');
    }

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
    setMessages([INITIAL_MESSAGE]);
    setErrorFallback(false);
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
    resetChat
  };
}
