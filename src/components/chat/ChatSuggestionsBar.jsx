import React from 'react';
import { HelpCircle, Car, CreditCard, ShieldCheck, RotateCcw } from 'lucide-react';

export const DEFAULT_SUGGESTIONS = [
  { label: 'Ver autos en stock', icon: Car, prompt: '¿Qué autos tienen disponibles en stock actualmente?' },
  { label: 'Opciones de financiación', icon: CreditCard, prompt: '¿Cómo funciona la financiación y qué anticipo se necesita?' },
  { label: 'Garantía y revisión', icon: ShieldCheck, prompt: '¿Qué garantía mecánica tienen los autos usados?' },
  { label: 'Quiero entregar mi usado', icon: RotateCcw, prompt: '¿Aceptan permutas o autos usados como parte de pago?' },
];

function buildContextualSuggestions(activeCar) {
  if (activeCar && activeCar.marca && activeCar.modelo) {
    const autoLabel = `${activeCar.marca} ${activeCar.modelo}`;
    return [
      {
        label: `Precio y financiación`,
        icon: CreditCard,
        prompt: `¿Cuánto vale y qué financiación tiene este ${autoLabel}?`,
      },
      {
        label: `Entregar usado en permuta`,
        icon: RotateCcw,
        prompt: `¿Aceptan permutas o autos usados como parte de pago por este ${autoLabel}?`,
      },
      {
        label: `Coordinar visita para verlo`,
        icon: Car,
        prompt: `¿Puedo coordinar una visita para ir a ver este ${autoLabel}?`,
      },
      {
        label: `Garantía y revisión técnica`,
        icon: ShieldCheck,
        prompt: `¿Qué garantía mecánica y papeles tiene este ${autoLabel}?`,
      },
    ];
  }
  return DEFAULT_SUGGESTIONS;
}

/**
 * ChatSuggestionsBar - Barra de Sugerencias Rápidas de CentroAI (SRP).
 * Componente puro que renderiza las consultas frecuentes y delega la selección.
 */
export default function ChatSuggestionsBar({ suggestions = undefined, activeCar, onSelect }) {
  const items = suggestions !== undefined ? suggestions : (activeCar ? buildContextualSuggestions(activeCar) : DEFAULT_SUGGESTIONS);
  if (!items || items.length === 0) return null;

  return (
    <div className="pt-1.5 space-y-2">
      <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1 flex items-center gap-1.5">
        <HelpCircle className="w-3.5 h-3.5 text-accent-500" />
        Consultas frecuentes:
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {items.map((item, idx) => {
          const Icon = item.icon;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelect(item.prompt)}
              className="flex items-center gap-2 text-left text-xs bg-white dark:bg-slate-900 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2.5 transition-all shadow-xs hover:border-slate-300 dark:hover:border-slate-700 group cursor-pointer"
            >
              <Icon className="w-4 h-4 text-accent-500 group-hover:scale-110 transition-transform shrink-0" />
              <span className="font-medium leading-snug">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
