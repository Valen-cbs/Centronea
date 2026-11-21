import { Loader2 } from 'lucide-react';
import type { VehicleSaveProgress } from '../../services/carService.js';

export default function VehicleSaveStatus({ progress, creating = false }: { progress?: VehicleSaveProgress; creating?: boolean }) {
  const message = progress?.phase === 'preparing-photos'
    ? `Optimizando fotos (${progress.completed}/${progress.total})`
    : progress?.phase === 'uploading-photos'
      ? `Subiendo fotos (${progress.completed}/${progress.total})`
      : creating ? 'Publicando vehículo…' : 'Guardando vehículo…';
  return <div role="status" className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-dm-700 p-4 text-sm">
    <Loader2 className="h-5 w-5 shrink-0 motion-safe:animate-spin text-accent-500" aria-hidden="true" />
    <div><p className="font-semibold">{message}</p><p>Podés seguir usando el panel. Te avisamos cuando termine.</p></div>
  </div>;
}
