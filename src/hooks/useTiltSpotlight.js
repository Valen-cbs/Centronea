import { useRef, useEffect } from 'react';

// Bandera global para detectar scroll activo en la ventana y pausar el cálculo de tilt
let isWindowScrolling = false;
let scrollTimeout = null;

if (typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
  window.addEventListener(
    'scroll',
    () => {
      isWindowScrolling = true;
      if (scrollTimeout) clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        isWindowScrolling = false;
      }, 100);
    },
    { passive: true }
  );
}

/**
 * useTiltSpotlight
 * Provee un efecto 3D Perspective Tilt y Spotlight especular estilo VisionOS / Apple TV.
 * Optimizado al 100% para 60/120fps:
 * - Omite cualquier cálculo mientras el usuario está haciendo scroll.
 * - Cachea getBoundingClientRect() al entrar a la tarjeta (evita forced reflows en cada mousemove).
 * - Agrupa escrituras de CSS en requestAnimationFrame.
 */
export function useTiltSpotlight({ maxTilt = 4, disabled = false } = {}) {
  const cardRef = useRef(null);

  useEffect(() => {
    const card = cardRef.current;
    if (!card || disabled) return;

    // Desactivar en pantallas táctiles puras para evitar overhead innecesario
    const isTouch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    if (isTouch) return;

    let isHovered = false;
    let cachedRect = null;
    let rafId = null;

    const handlePointerEnter = () => {
      if (isWindowScrolling) return;
      cachedRect = card.getBoundingClientRect();
    };

    const handlePointerMove = (e) => {
      // Si el usuario está scrolleando, no interferir con el pipeline de scroll
      if (isWindowScrolling) return;

      if (!cachedRect) {
        cachedRect = card.getBoundingClientRect();
      }

      const x = e.clientX - cachedRect.left;
      const y = e.clientY - cachedRect.top;

      const centerX = cachedRect.width / 2;
      const centerY = cachedRect.height / 2;

      // Inclinación 3D proporcional y suave
      const rotateX = ((y - centerY) / centerY) * -maxTilt;
      const rotateY = ((x - centerX) / centerX) * maxTilt;

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);
        card.style.setProperty('--tilt-x', `${rotateX.toFixed(2)}deg`);
        card.style.setProperty('--tilt-y', `${rotateY.toFixed(2)}deg`);

        if (!isHovered) {
          isHovered = true;
          card.style.setProperty('--spotlight-opacity', '1');
        }
      });
    };

    const handlePointerLeave = () => {
      cachedRect = null;
      if (rafId) cancelAnimationFrame(rafId);
      isHovered = false;
      card.style.setProperty('--tilt-x', '0deg');
      card.style.setProperty('--tilt-y', '0deg');
      card.style.setProperty('--spotlight-opacity', '0');
    };

    card.addEventListener('pointerenter', handlePointerEnter, { passive: true });
    card.addEventListener('pointermove', handlePointerMove, { passive: true });
    card.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      card.removeEventListener('pointerenter', handlePointerEnter);
      card.removeEventListener('pointermove', handlePointerMove);
      card.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [maxTilt, disabled]);

  return cardRef;
}
