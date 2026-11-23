import { useRef, useLayoutEffect, useCallback } from 'react';

const FOLLOW_TIME_MS = 80;
const BOTTOM_THRESHOLD_PX = 24;

/** Sigue el final de la conversación mientras el usuario esté leyendo los mensajes nuevos. */
export function useChatScroll({ isOpen, messages, isLoading }: {
  isOpen: boolean;
  messages: readonly { id?: string }[];
  isLoading: boolean;
}) {
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isAutoScrollActiveRef = useRef(true);
  const frame = useRef<number | null>(null);
  const lastTop = useRef(0);
  const wasOpen = useRef(false);
  const isWelcomeOnly = messages.length === 1 && messages[0]?.id === 'init-1';

  const stopFollowing = useCallback(() => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  const handleScroll = useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const top = container.scrollTop;
    const previous = lastTop.current;
    if (Math.abs(top - previous) < 1) return;
    lastTop.current = top;
    const distance = container.scrollHeight - top - container.clientHeight;
    // La rueda, el gesto táctil y la barra de desplazamiento tienen prioridad.
    isAutoScrollActiveRef.current = distance <= (top < previous ? 1 : BOTTOM_THRESHOLD_PX);
    if (!isAutoScrollActiveRef.current) stopFollowing();
  }, [stopFollowing]);

  useLayoutEffect(() => stopFollowing, [isOpen, stopFollowing]);

  useLayoutEffect(() => {
    const opening = isOpen && !wasOpen.current;
    wasOpen.current = isOpen;
    const container = messagesContainerRef.current;
    if (!isOpen || !container) return;

    if (opening || isWelcomeOnly) {
      stopFollowing();
      isAutoScrollActiveRef.current = true;
      container.scrollTop = isWelcomeOnly ? 0 : container.scrollHeight;
      lastTop.current = container.scrollTop;
      return;
    }
    if (!isAutoScrollActiveRef.current || frame.current !== null) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let lastFrameTime: number | undefined;
    const followBottom = (time: number) => {
      frame.current = null;
      if (!isAutoScrollActiveRef.current) return;

      const bottom = Math.max(0, container.scrollHeight - container.clientHeight);
      const top = container.scrollTop;
      const remaining = bottom - top;
      if (remaining <= 1 || reducedMotion) {
        container.scrollTop = bottom;
        lastTop.current = container.scrollTop;
        return;
      }

      // Una sola animación sigue el alto actual aunque se agreguen varios fragmentos.
      const elapsed = lastFrameTime === undefined ? 16 : Math.min(32, time - lastFrameTime);
      lastFrameTime = time;
      const step = Math.max(1, remaining * (1 - Math.exp(-elapsed / FOLLOW_TIME_MS)));
      container.scrollTop = Math.min(bottom, top + step);
      lastTop.current = container.scrollTop;
      frame.current = window.requestAnimationFrame(followBottom);
    };
    frame.current = window.requestAnimationFrame(followBottom);
  }, [messages, isLoading, isOpen, isWelcomeOnly, stopFollowing]);

  return { messagesContainerRef, isAutoScrollActiveRef, handleScroll };
}
