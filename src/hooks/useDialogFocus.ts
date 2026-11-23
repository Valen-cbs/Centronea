import { useLayoutEffect, useRef } from 'react';

import type { RefObject } from 'react';

function focusableElements(dialog: HTMLElement) {
  return [...dialog.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')]
    .filter((element): element is HTMLElement => element instanceof HTMLElement && element.tabIndex >= 0 &&
      !element.matches(':disabled, [hidden]') && !element.closest('[hidden], [inert], [aria-hidden="true"]'));
}

interface ActiveDialog {
  dialog: HTMLElement;
  previousFocus: HTMLElement | null;
  focusFirst: () => void;
}

const activeDialogs: ActiveDialog[] = [];

/** Foco inicial, navegación con Tab, Escape y retorno sin desplazar la página. */
export function useDialogFocus({ isOpen, dialogRef, onClose, canClose = true, initialFocusRef, onKeyDown }: {
  isOpen: boolean;
  dialogRef: RefObject<HTMLElement | null>;
  onClose?: (() => void) | null;
  canClose?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onKeyDown?: (event: KeyboardEvent) => void;
}) {
  const handlers = useRef({ onClose, canClose, onKeyDown });
  useLayoutEffect(() => { handlers.current = { onClose, canClose, onKeyDown }; }, [onClose, canClose, onKeyDown]);

  // Actualizar la pila y devolver el foco en el mismo commit que muestra u oculta el diálogo.
  useLayoutEffect(() => {
    if (!isOpen || !dialogRef.current) return;
    const dialog = dialogRef.current;
    const owner = dialog.ownerDocument;
    const previous = owner.activeElement;
    const entry: ActiveDialog = {
      dialog,
      previousFocus: previous instanceof HTMLElement ? previous : null,
      focusFirst: () => {
        const elements = focusableElements(dialog);
        const initial = initialFocusRef?.current;
        const target = initial && elements.includes(initial) ? initial : elements[0] || dialog;
        target.focus({ preventScroll: true });
      },
    };
    const isTop = () => activeDialogs.at(-1) === entry;
    activeDialogs.push(entry);
    entry.focusFirst();

    const containFocus = (event: FocusEvent) => {
      if (isTop() && (!(event.target instanceof Node) || !dialog.contains(event.target))) entry.focusFirst();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTop() || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (handlers.current.canClose) handlers.current.onClose?.();
        return;
      }
      if (event.key !== 'Tab') {
        handlers.current.onKeyDown?.(event);
        return;
      }
      const elements = focusableElements(dialog);
      const first = elements[0] || dialog;
      const last = elements.at(-1) || dialog;
      if (!elements.length || !dialog.contains(owner.activeElement) ||
        (event.shiftKey ? owner.activeElement === first : owner.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
      }
    };

    owner.addEventListener('focusin', containFocus);
    owner.defaultView?.addEventListener('keydown', handleKeyDown);
    return () => {
      owner.removeEventListener('focusin', containFocus);
      owner.defaultView?.removeEventListener('keydown', handleKeyDown);
      const wasTop = isTop();
      const index = activeDialogs.indexOf(entry);
      const upper = activeDialogs[index + 1];
      if (upper && dialog.contains(upper.previousFocus)) upper.previousFocus = entry.previousFocus;
      activeDialogs.splice(index, 1);
      if (!wasTop) return;
      const top = activeDialogs.at(-1);
      const target = entry.previousFocus;
      if (target?.isConnected && (!top || top.dialog.contains(target))) target.focus({ preventScroll: true });
      else top?.focusFirst();
    };
  }, [isOpen, dialogRef, initialFocusRef]);
}
