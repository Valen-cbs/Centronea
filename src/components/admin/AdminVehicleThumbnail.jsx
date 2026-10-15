import { Camera } from 'lucide-react';

export default function AdminVehicleThumbnail({ auto }) {
  const count = auto.fotos?.length ?? 0;
  const label = `${count} foto${count === 1 ? '' : 's'}`;

  return <div className="admin-vehicle-thumbnail h-12 w-16 shrink-0 rounded-xl bg-slate-100 dark:bg-dm-800">
    {auto.fotos?.[0]
      ? <img src={auto.fotos[0]} alt={`${auto.marca} ${auto.modelo}`} className="h-full w-full object-cover" loading="lazy" />
      : <div className="flex h-full items-center justify-center text-[10px] text-slate-400">Sin foto</div>}
    {count > 0 && <span className="admin-vehicle-photo-count" aria-label={label} title={label}><Camera aria-hidden="true" /><span>{count}</span></span>}
  </div>;
}
