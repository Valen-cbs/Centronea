import { useEffect } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Check, AlertCircle, Info, X } from 'lucide-react';

export interface ToastAction { label: string; onClick: () => void }
interface ToastProps { message: string; type?: string; onClose?: () => void; duration?: number | null; action?: ToastAction | null }

/**
 * Toast - Componente de notificación flotante profesional y unificado.
 *
 * Sigue los estándares modernos de interfaces de alta calidad:
 * - Posicionado en la parte superior derecha (desktop) y superior central (mobile).
 * - Estética sobria (glassmorphism oscuro/zinc en dark mode y blanco nítido en light mode).
 * - Iconografía minimalista sin recuadros toscos ni colores estridentes.
 * - Descarte automático y manual accesible.
 */
export default function Toast({ message, type = 'success', onClose, duration = null, action = null }: ToastProps) {
  useEffect(() => {
    if (!duration || !onClose) return;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [duration, onClose]);

  if (!message) return null;

  const styles: Record<string, { icon: LucideIcon; iconWrap: string; borderAccent: string } | undefined> = {
    success: {
      icon: Check,
      iconWrap: 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-400 ring-1 ring-emerald-500/20 dark:ring-emerald-400/30',
      borderAccent: 'border-slate-200/90 dark:border-white/10',
    },
    error: {
      icon: AlertCircle,
      iconWrap: 'bg-rose-500/10 text-rose-600 dark:bg-rose-400/15 dark:text-rose-400 ring-1 ring-rose-500/20 dark:ring-rose-400/30',
      borderAccent: 'border-slate-200/90 dark:border-white/10',
    },
    info: {
      icon: Info,
      iconWrap: 'bg-accent-500/10 text-accent-600 dark:bg-accent-400/15 dark:text-accent-400 ring-1 ring-accent-500/20 dark:ring-accent-400/30',
      borderAccent: 'border-slate-200/90 dark:border-white/10',
    },
  };
  const typeConfig = styles[type] || {
    icon: Info,
    iconWrap: 'bg-slate-500/10 text-slate-600 dark:bg-slate-400/15 dark:text-slate-300 ring-1 ring-slate-500/20',
    borderAccent: 'border-slate-200/90 dark:border-white/10',
  };

  const Icon = typeConfig.icon;

  return (
    <aside
      aria-live="polite"
      role="status"
      className="fixed top-4 inset-x-4 max-w-sm mx-auto sm:inset-x-auto sm:top-5 sm:right-6 sm:mx-0 sm:max-w-md z-[100] pointer-events-none animate-in fade-in slide-in-from-top-3 duration-200"
    >
      <div
        className={`pointer-events-auto flex items-center gap-2.5 sm:gap-3 py-2 px-3 sm:py-2.5 sm:px-4 rounded-xl border ${typeConfig.borderAccent} bg-white/95 dark:bg-[#121215]/95 text-slate-900 dark:text-zinc-100 shadow-xl shadow-slate-900/10 dark:shadow-2xl dark:shadow-black/70 backdrop-blur-md transition-all`}
      >
        <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${typeConfig.iconWrap}`}>
          <Icon className="h-3.5 w-3.5 stroke-[2.5]" />
        </div>

        <p className="flex-1 min-w-0 pr-1 text-xs sm:text-sm font-medium tracking-tight text-slate-800 dark:text-zinc-100 select-none">
          {message}
        </p>

        {action && (
          <button
            type="button"
            onClick={() => {
              action.onClick?.();
              onClose?.();
            }}
            className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 active:scale-95 transition-all shadow-xs cursor-pointer whitespace-nowrap"
          >
            {action.label}
          </button>
        )}

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar notificación"
            className="shrink-0 rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:text-zinc-400 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </aside>
  );
}
