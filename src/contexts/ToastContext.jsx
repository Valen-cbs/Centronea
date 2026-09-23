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

  const showToast = useCallback((message, type = 'success', duration = 3200) => {
    if (!message) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    setToast({ message, type, id: Date.now() });

    if (duration > 0) {
      timerRef.current = setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, duration);
    }
  }, []);

  const success = useCallback((message, duration) => {
    showToast(message, 'success', duration);
  }, [showToast]);

  const error = useCallback((message, duration) => {
    showToast(message, 'error', duration);
  }, [showToast]);

  const info = useCallback((message, duration) => {
    showToast(message, 'info', duration);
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
