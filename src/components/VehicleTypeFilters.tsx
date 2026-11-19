import type { SVGProps } from 'react';
import type { VehicleType } from '../../shared/vehicleTypes.js';
import { CarFront, Motorbike, Van } from 'lucide-react';

function PickupIcon({ className, strokeWidth = 1.8, ...props }: SVGProps<SVGSVGElement>) {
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
] as const;

export default function VehicleTypeFilters({ value = '', onChange }: { value?: string; onChange: (value: VehicleType | '') => void }) {
  return (
    <div className="mx-auto grid w-full max-w-4xl grid-cols-4 gap-1 border-b border-slate-200 dark:border-white/10 sm:gap-4" role="group" aria-label="Filtrar por tipo de vehículo">
      {TYPES.map(({ value: type, label, Icon }) => {
        const selected = value === type;
        return (
          <button
            key={type}
            type="button"
            aria-pressed={selected}
            aria-label={selected ? `Mostrar todos los vehículos; quitar filtro ${label}` : `Mostrar ${label}`}
            onClick={() => onChange(selected ? '' : type)}
            className={`relative flex min-h-14 min-w-0 touch-manipulation flex-col items-center justify-center gap-1 border-b-2 px-0.5 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 sm:min-h-14 sm:flex-row sm:gap-2 sm:px-3 ${selected
              ? 'border-accent-600 text-slate-950 dark:border-accent-400 dark:text-white'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-dm-400 dark:hover:text-white'}`}
          >
            <Icon className="h-4 w-4 shrink-0 min-[390px]:h-[18px] min-[390px]:w-[18px]" aria-hidden="true" strokeWidth={1.8} />
            <span className="whitespace-nowrap text-[10px] font-medium leading-tight min-[390px]:text-[11px] sm:text-sm">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
