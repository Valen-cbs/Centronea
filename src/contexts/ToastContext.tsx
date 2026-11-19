import { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';
import type { PropsWithChildren } from 'react';
import type { ToastAction } from '../components/Toast.jsx';
import Toast from '../components/Toast.jsx';

type ToastOptions = { type?: string; duration?: number; action?: ToastAction };
type ToastDuration = number | Omit<ToastOptions, 'type'>;
type ToastShortcut = (message: string, duration?: ToastDuration, action?: ToastAction | null) => void;
interface ToastApi {
  showToast(message: string, type?: string | ToastOptions, duration?: ToastDuration, action?: ToastAction | null): void;
  dismissToast(): void;
  success: ToastShortcut;
  error: ToastShortcut;
  info: ToastShortcut;
}
interface ToastState { message: string; type: string; id: number; action: ToastAction | null }
const ToastContext = createContext<ToastApi | null>(null);

/**
 * ToastProvider provee un sistema global y unificado de notificaciones toast.
 * Reemplaza cualquier banner o aviso verde invasivo por notificaciones
 * de estándar profesional, flotantes en la parte superior.
 */
export function ToastProvider({ children }: PropsWithChildren) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback<ToastApi['showToast']>((message, type = 'success', duration = 3200, action = null) => {
    if (!message) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    let toastAction = action;
    let toastDuration = typeof duration === 'number' ? duration : 3200;
    let toastType = typeof type === 'string' ? type : 'success';

    if (typeof type === 'object' && type !== null) {
      toastType = type.type || 'success';
      toastDuration = type.duration ?? 3200;
      toastAction = type.action || null;
    } else if (typeof duration === 'object' && duration !== null) {
      toastDuration = duration.duration ?? 3200;
      toastAction = duration.action || null;
    }

    setToast({ message, type: toastType, id: Date.now(), action: toastAction });

    if (toastDuration > 0) {
      timerRef.current = setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, toastDuration);
    }
  }, []);

  const success = useCallback<ToastShortcut>((message, duration, action) => {
    showToast(message, 'success', duration, action);
  }, [showToast]);

  const error = useCallback<ToastShortcut>((message, duration, action) => {
    showToast(message, 'error', duration, action);
  }, [showToast]);

  const info = useCallback<ToastShortcut>((message, duration, action) => {
    showToast(message, 'info', duration, action);
  }, [showToast]);

  const contextValue = useMemo(() => ({
    showToast,
    dismissToast,
    success,
    error,
    info,
  }), [showToast, dismissToast, success, error, info]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          action={toast.action}
          onClose={dismissToast}
        />
      )}
    </ToastContext.Provider>
  );
}

const defaultToastContext: ToastApi = {
  showToast: () => {},
  dismissToast: () => {},
  success: () => {},
  error: () => {},
  info: () => {},
};

export function useToast() {
  const context = useContext(ToastContext);
  return context || defaultToastContext;
}
