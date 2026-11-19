import type { MouseEvent, PointerEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

const DRAG_THRESHOLD = 7;
const EDGE_THRESHOLD = 16;
const TOUCH_DRAG_THRESHOLD = 10;
const VERTICAL_ANCHORS = ['top', 'upper-middle', 'lower-middle', 'bottom'];
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));
type Placement = { corner: string; minimized: boolean };
type Bounds = { width: number; height: number; top: number; bottom: number };
type DragGesture = { id: number; startX: number; startY: number; x: number; y: number; size: number; area: Bounds; dragging: boolean; threshold: number };
const DEFAULT_PLACEMENT: Placement = { corner: 'bottom-right', minimized: false };

// Los píxeles solo se usan durante el gesto. En reposo mandan los anclajes CSS.
export function useDraggableLauncher() {
  const launcherRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<DragGesture | null>(null);
  const settled = useRef(DEFAULT_PLACEMENT);
  const suppressClick = useRef(false);
  const frame = useRef<number | null>(null);
  const snapAnimation = useRef<Animation | null>(null);
  const [placement, setPlacement] = useState(DEFAULT_PLACEMENT);

  const bounds = useCallback(() => {
    const style = launcherRef.current ? window.getComputedStyle(launcherRef.current) : null;
    const gap = Number.parseFloat(style?.getPropertyValue('--launcher-gap') ?? '') || 12;
    const header = Number.parseFloat(style?.getPropertyValue('--launcher-header-bottom') ?? '') || 0;
    const safeTop = Number.parseFloat(style?.getPropertyValue('--launcher-safe-top') ?? '') || 0;
    const safeBottom = Number.parseFloat(style?.getPropertyValue('--launcher-safe-bottom') ?? '') || 0;
    return {
      width: window.innerWidth,
      height: window.innerHeight,
      top: Math.max(header, safeTop) + gap,
      bottom: gap + safeBottom,
    };
  }, []);

  const settle = useCallback((next: Placement, animate = true) => {
    const node = launcherRef.current;
    if (!node) return;
    const from = node.getBoundingClientRect();
    snapAnimation.current?.cancel();
    node.dataset.dragging = 'false';
    node.dataset.placement = next.corner;
    node.dataset.minimized = String(next.minimized);
    for (const property of ['left', 'top', 'right', 'bottom', 'translate', '--launcher-size']) node.style.removeProperty(property);
    node.style.setProperty('--launcher-height', `${node.offsetHeight}px`);
    settled.current = next;
    setPlacement(next);
    if (animate && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      const to = node.getBoundingClientRect();
      // El encaje anima solo el compositor; no modifica el scroll ni la posición elegida.
      snapAnimation.current = node.animate?.([
        { transform: `translate3d(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px, 0)` },
        { transform: 'translate3d(0, 0, 0)' },
      ], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' });
      // Un gesto nuevo o el desmontaje pueden cancelar el encaje en curso.
      snapAnimation.current?.finished.catch(() => {});
    }
  }, []);

  function finish(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    gesture.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    if (current.dragging) {
      suppressClick.current = true;
      if (cancelled) settle(settled.current);
      else {
        const area = bounds();
        const side = current.x < area.width / 2 ? 'left' : 'right';
        const firstCenter = area.top + current.size / 2;
        const lastCenter = Math.max(firstCenter, area.height - area.bottom - current.size / 2);
        const fraction = lastCenter > firstCenter ? (current.y - firstCenter) / (lastCenter - firstCenter) : 0;
        const vertical = VERTICAL_ANCHORS[Math.round(clamp(fraction, 0, 1) * (VERTICAL_ANCHORS.length - 1))];
        settle({ corner: `${vertical}-${side}`, minimized: current.x <= EDGE_THRESHOLD || current.x >= area.width - EDGE_THRESHOLD });
      }
    }
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  useEffect(() => {
    const header = document.querySelector('header');
    function measureHeader() {
      const node = launcherRef.current;
      if (node) node.style.setProperty('--launcher-header-bottom', `${Math.ceil(header?.getBoundingClientRect().bottom || 0)}px`);
      if (gesture.current) gesture.current.area = bounds();
    }
    // Incluye cambios de tipografía, breakpoint y tamaño, sin escuchar el scroll.
    const headerObserver = header && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureHeader) : null;
    if (header) headerObserver?.observe(header, { box: 'border-box' });
    measureHeader();
    // La altura real mantiene los puntos intermedios alineados al cambiar de tamaño o minimizar.
    const node = launcherRef.current;
    const measureLauncher = () => node?.style.setProperty('--launcher-height', `${node.offsetHeight}px`);
    const launcherObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureLauncher) : null;
    if (node) launcherObserver?.observe(node);
    measureLauncher();
    // Redimensionar solo actualiza los límites del gesto; nunca reposiciona un botón en reposo.
    function handleResize() {
      measureHeader();
      measureLauncher();
    }
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      headerObserver?.disconnect();
      launcherObserver?.disconnect();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      snapAnimation.current?.cancel();
    };
  }, [bounds]);

  return {
    launcherRef,
    placement,
    dragHandlers: {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (event.isPrimary === false || event.button !== 0 || gesture.current) return;
        snapAnimation.current?.cancel();
        suppressClick.current = false;
        gesture.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY,
          size: event.currentTarget.offsetHeight, area: bounds(), dragging: false,
          threshold: event.pointerType === 'touch' ? TOUCH_DRAG_THRESHOLD : DRAG_THRESHOLD };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        const current = gesture.current;
        if (!current || current.id !== event.pointerId) return;
        const node = launcherRef.current;
        if (!node) return;
        if (!current.dragging) {
          if (Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < current.threshold) return;
          // El toque abre normalmente; deslizar el botón inicia el arrastre sin espera.
          current.dragging = true;
          node.style.setProperty('--launcher-size', `${current.size}px`);
          node.dataset.dragging = 'true';
        }
        current.x = clamp(event.clientX, 0, current.area.width);
        current.y = clamp(event.clientY, current.area.top + current.size / 2, current.area.height - current.area.bottom - current.size / 2);
        if (frame.current === null) frame.current = requestAnimationFrame(() => {
          frame.current = null;
          node.style.left = '0px';
          node.style.top = 'var(--launcher-top-limit)';
          node.style.right = 'auto';
          node.style.bottom = 'auto';
          node.style.translate = `${current.x - current.size / 2}px ${current.y - current.size / 2 - current.area.top}px`;
        });
      },
      onPointerUp: (event: PointerEvent<HTMLButtonElement>) => finish(event),
      onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => finish(event, true),
      onLostPointerCapture: (event: PointerEvent<HTMLButtonElement>) => finish(event, true),
      onClickCapture(event: MouseEvent<HTMLButtonElement>) {
        if (suppressClick.current && event.detail !== 0) {
          event.preventDefault();
          event.stopPropagation();
          suppressClick.current = false;
        } else if (settled.current.minimized) {
          event.preventDefault();
          event.stopPropagation();
          settle({ ...settled.current, minimized: false });
        }
      },
    },
  };
}
