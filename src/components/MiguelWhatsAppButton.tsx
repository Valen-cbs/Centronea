import type { ActiveCar } from '../lib/activeCarContext.js';
import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { buildWhatsAppUrl } from '../../shared/constants.js';
import { useConfig } from '../contexts/ConfigContext.jsx';
import { buildConciseWhatsAppMessage } from '../lib/chatContextExtractor.js';

export default function MiguelWhatsAppButton({ customText = '', messages = null, explicitRef = '', activeCar = null }: {
  customText?: string;
  messages?: { role: string; content: string }[] | null;
  explicitRef?: string;
  activeCar?: ActiveCar | null;
}) {
  const { whatsappPhone } = useConfig();

  const text = useMemo(() => {
    if (customText) return customText;
    return buildConciseWhatsAppMessage(messages ?? undefined, explicitRef, activeCar);
  }, [customText, messages, explicitRef, activeCar]);

  const href = buildWhatsAppUrl({ phone: whatsappPhone, text });

  return (
    <div className="my-2.5 not-prose w-full">
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="group relative flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-600/25 border border-emerald-400/40 transition-all transform hover:-translate-y-0.5 active:scale-[0.98]"
      >
        {/* Glow animado de fondo */}
        <span className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-500 opacity-40 blur-sm group-hover:opacity-75 transition duration-500 -z-10" />

        <div className="flex items-center gap-3">
          <div className="relative flex items-center justify-center w-9 h-9 sm:w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md text-white shadow-inner group-hover:scale-105 transition-transform shrink-0">
            {/* Ícono oficial WhatsApp */}
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
              <path d="M12 2a9.9 9.9 0 0 0-8.5 15l-1.2 4.3 4.5-1.2A10 10 0 1 0 12 2Zm0 18.1a8 8 0 0 1-4.1-1.1l-.3-.2-2.7.7.7-2.6-.2-.3A8.2 8.2 0 1 1 12 20.1Zm4.4-6.1c-.2-.1-1.5-.8-1.7-.9-.2-.1-.4-.1-.6.1l-.8.9c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.1-.2 0-.4.1-.5l.6-.7c.1-.2.2-.4.1-.6l-.8-1.9c-.1-.3-.3-.3-.5-.3H8.4c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1 2.7a11 11 0 0 0 4.2 3.7c2.4.9 2.4.6 2.9.5.4 0 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.3-.2-.5-.3Z" />
            </svg>
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-300 rounded-full ring-2 ring-emerald-700 animate-pulse" />
          </div>

          <div className="flex flex-col text-left">
            <span className="text-xs sm:text-sm font-bold text-white leading-tight flex items-center gap-1.5">
              Hablar con Miguel
              <span className="text-[9px] sm:text-[10px] bg-white/25 px-1.5 py-0.2 rounded-full font-semibold uppercase tracking-wider">
                Titular
              </span>
            </span>
            <span className="text-[10px] sm:text-[11px] text-emerald-100 font-medium leading-tight mt-0.5">
              WhatsApp directo • Atención personalizada
            </span>
          </div>
        </div>

        <div className="flex items-center justify-center w-7 h-7 sm:w-8 h-8 rounded-xl bg-white/15 group-hover:bg-white/25 transition shrink-0">
          <ArrowRight className="w-4 h-4 text-white group-hover:translate-x-0.5 transition-transform" />
        </div>
      </a>
    </div>
  );
}
