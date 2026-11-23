import { useEffect, useLayoutEffect, useRef } from 'react';
import { Check, AlertCircle, Info, X } from 'lucide-react';

export interface ToastAction { label: string; onClick: () => void }
interface ToastProps { message: string; type?: string; onClose?: () => void; duration?: number | null; action?: ToastAction | null }

export default function Toast({ message, type = 'success', onClose, duration = null, action = null }: ToastProps) {
  useEffect(() => {
    if (!duration || !onClose) return;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [duration, onClose]);

  const notice = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const header = document.querySelector('.admin-dashboard-topbar');
    if (!header) return;
    const position = () => {
      const bottom = Math.max(0, header.getBoundingClientRect().bottom);
      notice.current?.style.setProperty('--notice-offset', `${bottom}px`);
    };
    position();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(position) : null;
    observer?.observe(header);
    window.addEventListener('scroll', position, { passive: true, capture: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', position, true);
    };
  }, [message]);

  if (!message) return null;
  const Icon = type === 'success' ? Check : type === 'error' ? AlertCircle : Info;
  return (
    <aside ref={notice} role="status" aria-live="polite"
      className="pointer-events-none fixed inset-x-3 z-[100] flex justify-center sm:right-5 sm:left-auto sm:justify-end"
      style={{ top: 'calc(max(env(safe-area-inset-top), var(--notice-offset, 0px)) + 0.5rem)' }}>
      <div className="flex w-fit max-w-full items-center gap-2 rounded-lg border border-zinc-200 bg-white py-0.5 pl-3 pr-1 text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 sm:max-w-sm">
        <Icon aria-hidden="true" className={`size-4 shrink-0 ${type === 'error' ? 'text-rose-600 dark:text-rose-400' : 'text-accent-600 dark:text-accent-400'}`} />
        <div className="flex min-w-0 flex-wrap items-center gap-x-2">
          <p className="min-w-0 break-words text-xs font-medium leading-snug">{message}</p>
          {action && <button type="button" className="pointer-events-auto min-h-[38px] touch-manipulation text-xs font-semibold underline underline-offset-2"
            onClick={() => { action.onClick(); onClose?.(); }}>{action.label}</button>}
        </div>
        {onClose && <button type="button" onClick={onClose} aria-label="Cerrar notificación"
          className="pointer-events-auto grid size-10 shrink-0 touch-manipulation place-items-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
          <X aria-hidden="true" className="size-3.5" />
        </button>}
      </div>
    </aside>
  );
}
