import { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

/**
 * Componente Toast para notificaciones flotantes en el panel de administración.
 * Desaparece automáticamente luego de `duration` ms (por defecto 3500ms).
 */
export default function Toast({ message, type = 'success', onClose, duration = 3500 }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      onClose?.();
    }, duration);
    return () => clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  const config = {
    success: {
      icon: CheckCircle2,
      iconColor: 'text-emerald-500 dark:text-emerald-400',
      badgeBg: 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20',
      borderAccent: 'border-emerald-500/30 dark:border-emerald-500/20',
    },
    error: {
      icon: AlertCircle,
      iconColor: 'text-rose-500 dark:text-rose-400',
      badgeBg: 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20',
      borderAccent: 'border-rose-500/30 dark:border-rose-500/20',
    },
    info: {
      icon: Info,
      iconColor: 'text-accent-500 dark:text-accent-400',
      badgeBg: 'bg-accent-50 dark:bg-accent-500/10 border-accent-200 dark:border-accent-500/20',
      borderAccent: 'border-accent-500/30 dark:border-accent-500/20',
    },
  }[type] || config.info;

  const Icon = config.icon;

  return (
    <aside
      aria-live="polite"
      role="status"
      className="fixed bottom-5 left-4 right-4 z-50 sm:left-auto sm:right-6 sm:max-w-md animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div
        className={`glass-panel flex items-center gap-3.5 p-4 shadow-xl border ${config.borderAccent} rounded-2xl`}
      >
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${config.badgeBg}`}>
          <Icon className={`h-5 w-5 ${config.iconColor}`} />
        </div>

        <div className="flex-1 pr-1 text-sm font-medium text-slate-800 dark:text-dm-100">
          {message}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar notificación"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-dm-800 hover:text-slate-700 dark:hover:text-dm-200 transition"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
