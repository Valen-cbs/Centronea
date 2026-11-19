import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';

/**
 * useChatScroll - Hook de Control de Desplazamiento y Scroll del Chat (SOLID: SRP).
 * 
 * Responsabilidad Única: Gestionar la posición de scroll, auto-desplazamiento suave/instantáneo,
 * detección de scroll manual del usuario y visibilidad del botón para volver al fondo.
 * 
 * @param {Object} params
 * @param {boolean} params.isOpen - Estado de visibilidad de la ventana del chat.
 * @param {Array} params.messages - Lista de mensajes actual.
 * @param {boolean} params.isLoading - Estado de carga del agente.
 * @param {boolean|import('react').MutableRefObject<boolean>} [params.isStreaming] - Si está recibiendo streaming activo.
 * @returns {Object}
 */
export function useChatScroll({ isOpen, messages, isLoading, isStreaming = false }: {
  isOpen: boolean;
  messages: readonly { id?: string }[];
  isLoading: boolean;
  isStreaming?: boolean | { current: boolean };
}) {
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isAutoScrollActiveRef = useRef(true);
  const isProgrammaticScrollRef = useRef(false);
  const programmaticScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevIsOpenRef = useRef(isOpen);
  const isWelcomeOnly = messages.length === 1 && messages[0]?.id === 'init-1';

  const getIsStreaming = useCallback(() => {
    if (typeof isStreaming === 'boolean') return isStreaming;
    if (isStreaming && typeof isStreaming === 'object' && 'current' in isStreaming) {
      return Boolean(isStreaming.current);
    }
    return false;
  }, [isStreaming]);

  /**
   * Scrollear al fondo de forma controlada (instantáneo durante streaming, suave para acciones discretas de usuario).
   * @param {boolean} [smooth=true]
   */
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

  /**
   * Detector de scroll manual del usuario (para no forzar el scroll si el usuario subió voluntariamente a leer).
   */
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

  // Al abrir, mostrar la bienvenida completa o el final de una conversación existente.
  useEffect(() => {
    const wasOpen = prevIsOpenRef.current;
    prevIsOpenRef.current = isOpen;
    if (!isOpen || wasOpen) return;

    isAutoScrollActiveRef.current = true;
    setShowScrollBottom(false);
    const positionOnOpen = () => {
      const container = messagesContainerRef.current;
      if (container) container.scrollTop = isWelcomeOnly ? 0 : container.scrollHeight;
    };
    positionOnOpen();
    const timer = setTimeout(positionOnOpen, 50);
    return () => clearTimeout(timer);
  }, [isOpen, isWelcomeOnly]);

  // Auto-scroll sincronizado con las mutaciones del DOM antes de pintar
  useLayoutEffect(() => {
    if (!isOpen) return;
    const container = messagesContainerRef.current;
    if (!container) return;

    if (isWelcomeOnly) {
      container.scrollTop = 0;
      return;
    }

    if (isAutoScrollActiveRef.current) {
      if (getIsStreaming()) {
        // Fijación instantánea al fondo durante streaming continuo:
        // Evita que cada nuevo chunk aborte la animación previa de 'smooth',
        // eliminando por completo el efecto de tironeo o lag.
        container.scrollTop = container.scrollHeight;
      } else {
        // Scroll fluido únicamente para eventos discretos (ej: envío de mensaje del usuario)
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth',
        });
      }
    }
  }, [messages, isLoading, isOpen, getIsStreaming, isWelcomeOnly]);

  // Limpieza de timers al desmontar
  useEffect(() => {
    return () => {
      if (programmaticScrollTimerRef.current) {
        clearTimeout(programmaticScrollTimerRef.current);
      }
    };
  }, []);

  return {
    messagesContainerRef,
    showScrollBottom,
    setShowScrollBottom,
    isAutoScrollActiveRef,
    scrollToBottom,
    handleScroll,
    handleUserWheelOrTouch,
  };
}
