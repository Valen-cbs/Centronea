import { useLayoutEffect, type RefObject } from 'react';

export function useGalleryEntrance(
  ref: RefObject<HTMLElement | null>, isOpen: boolean, openedAt?: RefObject<number | null>,
) {
  useLayoutEffect(() => {
    if (!isOpen || !ref.current || !openedAt) return;
    // La portada y el visor comparten el instante de entrada cuando el módulo se carga bajo demanda.
    const now = performance.now();
    openedAt.current ??= now;
    ref.current.style.animationDelay = `${openedAt.current - now}ms`;
  }, [ref, isOpen, openedAt]);
}
