import { useEffect } from 'react';
import type { RefObject } from 'react';

/**
 * useScrollIsolation
 * 
 * Principios SOLID y GRASP:
 * - Single Responsibility Principle (SRP): Encapsula exclusivamente el aislamiento de eventos de scroll
 *   y la gestión del bloqueo de scroll en el documento para interfaces superpuestas.
 * - GRASP (Information Expert & Low Coupling): Desacopla a ChatAgent del manejo de eventos DOM nativos,
 *   coordinando los límites de desplazamiento del contenedor con scroll.
 * 
 * @param {Object} params
 * @param {RefObject<HTMLElement | null>} params.containerRef - Ref al contenedor principal de la ventana de chat
 * @param {RefObject<HTMLElement | null>} [params.scrollableRef] - Ref al elemento interno con scroll (lista de mensajes)
 * @param {boolean} params.isActive - Indica si el chat está abierto
 * @param {boolean} [params.nativeScrolling] - Usar el overscroll de CSS para el contenedor.
 * @param {boolean} [params.isExpanded] - Indica si la ventana está en pantalla agrandada
 */
export function useScrollIsolation({ containerRef, scrollableRef, isActive, isExpanded = true, nativeScrolling = false }: {
  containerRef: RefObject<HTMLElement | null>;
  scrollableRef?: RefObject<HTMLElement | null>;
  isActive: boolean;
  isExpanded?: boolean;
  nativeScrolling?: boolean;
}) {
  // 1. Bloqueo estricto del scroll del fondo (catálogo) cuando el chat está agrandado
  useEffect(() => {
    if (!isActive || !isExpanded) return;

    const originalOverflow = document.body.style.overflow;
    const originalTouchAction = document.body.style.touchAction;

    document.body.style.overflow = 'hidden';
    if (!nativeScrolling) document.body.style.touchAction = 'none';

    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.touchAction = originalTouchAction;
    };
  }, [isActive, isExpanded, nativeScrolling]);

  // 2. Intercepción no pasiva de rueda y touchmove para anular el encadenamiento de scroll (scroll chaining)
  useEffect(() => {
    if (!isActive || nativeScrolling) return;

    const container = containerRef?.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      const scrollable = scrollableRef?.current;

      // Si el puntero está sobre áreas fijas del chat (cabecera, barra de inputs, sugerencias)
      if (!scrollable || !(e.target instanceof Node) || !scrollable.contains(e.target)) {
        if (isExpanded) {
          e.preventDefault();
        }
        e.stopPropagation();
        return;
      }

      // Si está sobre el área de mensajes con scroll
      const { scrollTop, scrollHeight, clientHeight } = scrollable;
      const deltaY = e.deltaY;

      const isScrollingUp = deltaY < 0;
      const isScrollingDown = deltaY > 0;
      const isAtTop = scrollTop <= 0;
      const isAtBottom = scrollTop + clientHeight >= scrollHeight - 1;

      // Si el usuario llega al tope superior o al fondo, impedir que el scroll se propague al catálogo
      if ((isScrollingUp && isAtTop) || (isScrollingDown && isAtBottom)) {
        e.preventDefault();
      }
      e.stopPropagation();
    };

    let touchStartY = 0;
    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        touchStartY = e.touches[0].clientY;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      const scrollable = scrollableRef?.current;

      if (!scrollable || !(e.target instanceof Node) || !scrollable.contains(e.target)) {
        if (isExpanded && e.cancelable) {
          e.preventDefault();
        }
        e.stopPropagation();
        return;
      }

      if (e.touches.length === 1) {
        const currentY = e.touches[0].clientY;
        const deltaY = touchStartY - currentY;
        const { scrollTop, scrollHeight, clientHeight } = scrollable;
        const isAtTop = scrollTop <= 0;
        const isAtBottom = scrollTop + clientHeight >= scrollHeight - 1;

        if ((deltaY < 0 && isAtTop) || (deltaY > 0 && isAtBottom)) {
          if (e.cancelable) e.preventDefault();
        }
      }
      e.stopPropagation();
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    container.addEventListener('touchstart', handleTouchStart, { passive: true });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });

    return () => {
      container.removeEventListener('wheel', handleWheel);
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
    };
  }, [isActive, isExpanded, nativeScrolling, containerRef, scrollableRef]);
}
