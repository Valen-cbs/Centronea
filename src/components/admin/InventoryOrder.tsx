import { RotateCcw } from 'lucide-react';
import FilterMenu from '../FilterMenu.jsx';
import { INVENTORY_SORT_OPTIONS } from '../../lib/adminInventoryNavigation.js';

export default function InventoryOrder({ value, label, onChange }: {
  value: string;
  label: string;
  onChange?: (value: string) => void;
}) {
  return (
    <div className="admin-inventory-sort items-center" role="group" aria-label={label}>
      <FilterMenu value={value} options={INVENTORY_SORT_OPTIONS} onChange={onChange} label={label} />
        {value !== 'published_desc' && (
          <button type="button" aria-label="Restablecer orden" title="Restablecer orden" className="grid size-10 shrink-0 place-items-center touch-manipulation rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800"
            onClick={() => onChange?.('published_desc')}><RotateCcw size={15} aria-hidden="true" /></button>
        )}

    </div>
  );
}
