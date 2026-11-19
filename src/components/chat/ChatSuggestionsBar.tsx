import type { LucideIcon } from 'lucide-react';
import type { ActiveCar } from '../../lib/activeCarContext.js';
import { ChevronRight, Car, CreditCard, ShieldCheck, RotateCcw } from 'lucide-react';

type ChatSuggestion = { label: string; icon: LucideIcon; prompt: string };

export const DEFAULT_SUGGESTIONS: ChatSuggestion[] = [
  { label: 'Ver autos en stock', icon: Car, prompt: '¿Qué autos tienen disponibles en stock actualmente?' },
  { label: 'Opciones de financiación', icon: CreditCard, prompt: '¿Cómo funciona la financiación y qué anticipo se necesita?' },
  { label: 'Garantía y revisión', icon: ShieldCheck, prompt: '¿Qué garantía mecánica tienen los autos usados?' },
  { label: 'Quiero entregar mi usado', icon: RotateCcw, prompt: '¿Aceptan permutas o autos usados como parte de pago?' },
];

function buildContextualSuggestions(activeCar: ActiveCar) {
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
export default function ChatSuggestionsBar({ suggestions = undefined, activeCar, onSelect }: { suggestions?: ChatSuggestion[] | null; activeCar?: ActiveCar | null; onSelect: (prompt: string) => void }) {
  const items = suggestions !== undefined ? suggestions : (activeCar ? buildContextualSuggestions(activeCar) : DEFAULT_SUGGESTIONS);
  if (!items || items.length === 0) return null;

  return (
    <div className="pt-1 space-y-3">
      <p className="text-xs text-zinc-500 dark:text-zinc-400 px-1">Consultas frecuentes:</p>
      <div className="overflow-hidden rounded-[20px] bg-white dark:bg-zinc-900 divide-y divide-zinc-100 dark:divide-zinc-800">
        {items.map((item, idx) => {
          const Icon = item.icon;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelect(item.prompt)}
              className="flex w-full min-h-[48px] items-center gap-3 px-4 py-3 text-left text-[13px] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer touch-manipulation"
            >
              <Icon aria-hidden="true" className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" strokeWidth={1.6} />
              <span className="flex-1 min-w-0 leading-snug">{item.label}</span>
              <ChevronRight aria-hidden="true" className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
