import { useRef, useEffect } from 'react';

/**
 * useTiltSpotlight
 * Provee un efecto 3D Perspective Tilt y Spotlight especular estilo VisionOS / Apple TV.
 * Optimizado al 100% para GPU usando CSS variables directas (0 re-renders de React).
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

    const handlePointerMove = (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      // Inclinación 3D proporcional y suave
      const rotateX = ((y - centerY) / centerY) * -maxTilt;
      const rotateY = ((x - centerX) / centerX) * maxTilt;

      card.style.setProperty('--mouse-x', `${x}px`);
      card.style.setProperty('--mouse-y', `${y}px`);
      card.style.setProperty('--tilt-x', `${rotateX.toFixed(2)}deg`);
      card.style.setProperty('--tilt-y', `${rotateY.toFixed(2)}deg`);
      
      if (!isHovered) {
        isHovered = true;
        card.style.setProperty('--spotlight-opacity', '1');
      }
    };

    const handlePointerLeave = () => {
      isHovered = false;
      card.style.setProperty('--tilt-x', '0deg');
      card.style.setProperty('--tilt-y', '0deg');
      card.style.setProperty('--spotlight-opacity', '0');
    };

    card.addEventListener('pointermove', handlePointerMove, { passive: true });
    card.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    return () => {
      card.removeEventListener('pointermove', handlePointerMove);
      card.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [maxTilt, disabled]);

  return cardRef;
}
