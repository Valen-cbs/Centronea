import { useRef, useLayoutEffect } from 'react';

/** Coloca el último turno al comienzo del área de lectura y conserva el desplazamiento manual. */
export function useChatScroll(isOpen: boolean, latestTurnId?: string) {
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const latestTurnRef = useRef<HTMLDivElement>(null);
  const readingPosition = useRef<{ turnId?: string; top: number } | null>(null);

  useLayoutEffect(() => {
    const container = messagesContainerRef.current;
    if (!isOpen || !container) return;

    const saved = readingPosition.current;
    const turn = latestTurnRef.current;
    const topPadding = parseFloat(getComputedStyle(container).paddingTop) || 0;
    container.scrollTop = saved && saved.turnId === latestTurnId
      ? saved.top
      : turn ? turn.offsetTop - topPadding : 0;

    return () => {
      readingPosition.current = { turnId: latestTurnId, top: container.scrollTop };
    };
  }, [isOpen, latestTurnId]);

  return { messagesContainerRef, latestTurnRef };
}
