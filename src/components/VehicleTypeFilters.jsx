import { CarFront, Motorbike, Van } from 'lucide-react';

function PickupIcon({ className, strokeWidth = 1.8, ...props }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
      <path d="M2 16V9h10v7M12 11h4l3 3h3v2H2" />
      <path d="M12 11v5M16 11v3h3" />
      <circle cx="6" cy="17" r="2" />
      <circle cx="18" cy="17" r="2" />
    </svg>
  );
}

const TYPES = [
  { value: 'auto', label: 'Autos', Icon: CarFront },
  { value: 'moto', label: 'Motos', Icon: Motorbike },
  { value: 'camioneta', label: 'Camionetas', Icon: PickupIcon },
  { value: 'utilitario', label: 'Utilitarios', Icon: Van },
];

export default function VehicleTypeFilters({ value = '', onChange }) {
  return (
    <div className="mx-auto grid w-full max-w-4xl grid-cols-4 gap-1.5 sm:gap-2" role="group" aria-label="Filtrar por tipo de vehículo">
      {TYPES.map(({ value: type, label, Icon }) => {
        const selected = value === type;
        return (
          <button
            key={type}
            type="button"
            aria-pressed={selected}
            aria-label={selected ? `Mostrar todos los vehículos; quitar filtro ${label}` : `Mostrar ${label}`}
            onClick={() => onChange(selected ? '' : type)}
            className={`flex min-h-[50px] min-w-0 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-lg border px-0.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 min-[390px]:min-h-[52px] sm:min-h-12 sm:flex-row sm:gap-2 sm:rounded-xl sm:px-2 lg:min-h-[52px] ${selected
              ? 'border-accent-500 bg-accent-500/10 text-amber-800 dark:text-accent-300'
              : 'border-slate-200 bg-white/80 text-slate-700 hover:border-accent-400/60 hover:bg-accent-500/5 dark:border-white/15 dark:bg-dm-900/65 dark:text-dm-200 dark:hover:border-accent-400/50'}`}
          >
            <Icon className="h-4 w-4 shrink-0 text-accent-500 min-[390px]:h-[18px] min-[390px]:w-[18px]" aria-hidden="true" strokeWidth={1.8} />
            <span className="whitespace-nowrap text-[9px] font-semibold leading-tight min-[390px]:text-[10px] sm:text-sm">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
