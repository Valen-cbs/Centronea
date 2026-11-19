import type { PublicVehicleRow } from '../types/catalog.js';
import { useState } from 'react';
import { Share2, Check } from 'lucide-react';
import { useToast } from '../contexts/ToastContext.jsx';

/**
 * Botón para compartir un vehículo.
 * Soporta Web Share API (menú nativo en celulares) y fallback con copia al portapapeles.
 */
export default function ShareCarButton({ auto, className = '' }: { auto?: Pick<PublicVehicleRow, 'marca' | 'modelo' | 'anio'> | null; className?: string }) {
  const [copied, setCopied] = useState(false);
  const { success } = useToast();

  const handleShare = async () => {
    if (!auto) return;

    const shareUrl = window.location.href;
    const shareTitle = `${auto.marca} ${auto.modelo} (${auto.anio}) | Centronea`;
    const shareText = `Mirá este ${auto.marca} ${auto.modelo} (${auto.anio}) en Centronea:`;

    // 1. Intentar Web Share API nativo (móviles Android / iOS)
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        // Si el usuario canceló el diálogo nativo (AbortError), no hacemos nada
        if (typeof err === 'object' && err !== null && 'name' in err && err.name === 'AbortError') return;
      }
    }

    // 2. Fallback: Copiar enlace al portapapeles
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = shareUrl;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }

      setCopied(true);
      success('Enlace copiado al portapapeles');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Si falla todo, se ignora silenciosamente
    }
  };

  return (
    <button
      type="button"
      onClick={handleShare}
      className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-dm-200 shadow-sm transition hover:-translate-y-0.5 hover:text-slate-900 dark:hover:text-white focus:outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-dm-700/30 ${
        copied ? '!border-emerald-500/50 !text-emerald-600 dark:!text-emerald-400' : ''
      } ${className}`.trim()}
    >
      {copied ? (
        <>
          <Check className="h-4 w-4 text-emerald-500 animate-in zoom-in-50 duration-200" />
          <span>¡Enlace copiado!</span>
        </>
      ) : (
        <>
          <Share2 className="h-4 w-4 text-slate-500 dark:text-dm-400" />
          <span>Compartir vehículo</span>
        </>
      )}
    </button>
  );
}
