import { useEffect } from 'react';

function focusableElements(dialog) {
  return [...dialog.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')]
    .filter(element => element instanceof HTMLElement && element.tabIndex >= 0 &&
      !element.matches(':disabled, [hidden]') && !element.closest('[hidden], [inert], [aria-hidden="true"]'));
}

/** Foco inicial, navegación con Tab, Escape y retorno sin desplazar la página. */
export function useDialogFocus({ isOpen, dialogRef, onClose = null, canClose = true, initialFocusRef = undefined }) {
  useEffect(() => {
    if (!isOpen || !dialogRef.current) return;
    const previousFocus = document.activeElement;
    const dialog = dialogRef.current;
    const focusFirst = () => (initialFocusRef?.current || focusableElements(dialog)[0] || dialog).focus({ preventScroll: true });
    focusFirst();
    const containFocus = event => {
      if (!dialog.contains(event.target)) focusFirst();
    };
    document.addEventListener('focusin', containFocus);
    return () => {
      document.removeEventListener('focusin', containFocus);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [isOpen, dialogRef, initialFocusRef]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = event => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (event.key === 'Escape' && canClose) {
        event.preventDefault();
        event.stopPropagation();
        onClose?.();
      }
      if (event.key !== 'Tab') return;
      const elements = focusableElements(dialog);
      const first = elements[0] || dialog;
      const last = elements.at(-1) || dialog;
      if (!elements.length || !dialog.contains(document.activeElement) ||
        (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, dialogRef, onClose, canClose]);
}
