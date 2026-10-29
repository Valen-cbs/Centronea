import { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';
import Toast from '../components/Toast.jsx';

const ToastContext = createContext(null);

/**
 * ToastProvider provee un sistema global y unificado de notificaciones toast.
 * Reemplaza cualquier banner o aviso verde invasivo por notificaciones
 * de estándar profesional, flotantes en la parte superior.
 */
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const dismissToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  /** @type {(message: string, type?: string|{type?: string, duration?: number, action?: {label: string, onClick: () => void}}, duration?: number|{duration?: number, action?: {label: string, onClick: () => void}}, action?: {label: string, onClick: () => void}) => void} */
  const showToast = useCallback((message, type = 'success', duration = 3200, action = null) => {
    if (!message) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    let toastAction = action;
    let toastDuration = typeof duration === 'number' ? duration : 3200;
    let toastType = type;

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

  const success = useCallback((message, duration, action) => {
    showToast(message, 'success', duration, action);
  }, [showToast]);

  const error = useCallback((message, duration, action) => {
    showToast(message, 'error', duration, action);
  }, [showToast]);

  const info = useCallback((message, duration, action) => {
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

const defaultToastContext = {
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
