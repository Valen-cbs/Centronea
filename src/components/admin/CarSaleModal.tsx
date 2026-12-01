import { vehiclePhotoUrls } from '../../lib/photoDisplayUrl.js';
import type { AutoCatalogItem } from '../../types/domain.js';
import { useRef, useState } from 'react';
import { Check, Loader2, RotateCcw, X } from 'lucide-react';
import { CAR_STATES, isSoldVehicle, requiresRepublishCondition, type CarState } from '../../../shared/vehiclePublication.js';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';

export default function CarSaleModal({ car, isSaving = false, onClose, onConfirm }: {
  car: AutoCatalogItem; isSaving?: boolean; onClose: () => void; onConfirm: (condition?: CarState) => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const isSold = isSoldVehicle(car);
  const needsCondition = requiresRepublishCondition(car);
  const [condition, setCondition] = useState<CarState>();
  const title = isSold ? '¿Volver a publicar este vehículo?' : '¿Marcar este vehículo como vendido?';

  useDialogFocus({ isOpen: true, dialogRef, initialFocusRef: closeRef, onClose, canClose: !isSaving });

  const Icon = isSold ? RotateCcw : Check;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]" role="dialog" aria-modal="true" aria-labelledby="sale-dialog-title" aria-describedby="sale-dialog-description">
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => !isSaving && onClose()} />
      <div ref={dialogRef} tabIndex={-1} className="admin-modal-card relative w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 dark:border-dm-800 bg-white dark:bg-dm-950 p-4 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent-500/20 bg-accent-500/10 text-accent-600 dark:text-accent-400">
            <Icon className="h-5 w-5" />
          </div>
          <button ref={closeRef} type="button" onClick={onClose} disabled={isSaving} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-dm-800 touch-manipulation disabled:opacity-50" aria-label="Cerrar ventana">
            <X className="h-5 w-5" />
          </button>
        </div>
        <h2 id="sale-dialog-title" className="mt-4 text-lg sm:text-xl font-bold text-slate-900 dark:text-white">{title}</h2>
        <p id="sale-dialog-description" className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-dm-300">
          {isSold
            ? 'El vehículo volverá al catálogo público y dejará de figurar en Autos vendidos.'
            : 'El vehículo dejará de aparecer en el catálogo público. Su ficha y sus fotos se conservarán en Autos vendidos, sin vencimiento.'}
        </p>
        <div className="my-5 flex items-center gap-3 rounded-2xl border border-slate-200/80 dark:border-dm-800 bg-slate-50 dark:bg-dm-900 p-3">
          {car.fotos?.[0] && <img src={vehiclePhotoUrls.thumbnail(car.fotos[0])} alt={`${car.marca} ${car.modelo}`} className="h-14 w-20 shrink-0 rounded-xl object-cover" />}
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white break-words">{car.marca} {car.modelo}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-dm-400">Año {car.anio} · {car.estado}</p>
          </div>
        </div>
        {needsCondition && (
          <label className="mb-4 block text-sm font-medium text-slate-700 dark:text-dm-200">
            Condición para publicar
            <select value={condition ?? ''} onChange={event => setCondition(CAR_STATES.find(state => state === event.target.value))}
              disabled={isSaving} required className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-dm-700 dark:bg-dm-950">
              <option value="" disabled>Seleccioná la condición</option>
              {CAR_STATES.map(state => <option key={state} value={state}>{state}</option>)}
            </select>
          </label>
        )}
        <div className="admin-modal-actions">
          <button type="button" onClick={onClose} disabled={isSaving} className="btn-secondary sm:flex-1 min-h-[38px] sm:min-h-10 shrink-0 touch-manipulation disabled:opacity-50">Cancelar</button>
          <button type="button" onClick={() => onConfirm(condition)} disabled={isSaving || (needsCondition && !condition)} className="btn-primary sm:flex-1 min-h-[38px] sm:min-h-10 shrink-0 inline-flex items-center justify-center gap-2 touch-manipulation disabled:opacity-50">
            {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isSaving ? 'Guardando...' : isSold ? 'Volver al catálogo' : 'Marcar vendido'}
          </button>
        </div>
      </div>
    </div>
  );
}
