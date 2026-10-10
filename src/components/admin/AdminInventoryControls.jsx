import { useId, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import SegmentedTabs from '../SegmentedTabs.jsx';
import SortSelect from '../SortSelect.jsx';

export default function AdminInventoryControls({ estado, onEstadoChange, estadoOptions, sortBy, onSortChange, sortOptions }) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  return (
    <div className={'admin-inventory-controls' + (!onEstadoChange ? ' admin-inventory-controls-sort-only' : '')}>
      <button type="button" className="admin-mobile-filter-toggle" aria-label={filtersOpen ? 'Ocultar filtros' : 'Mostrar filtros'} aria-expanded={filtersOpen} aria-controls={filtersId} onClick={() => setFiltersOpen(open => !open)}>
        <SlidersHorizontal aria-hidden="true" /><span>Filtros</span>{estado !== 'Todos' && onEstadoChange && <span className="admin-filter-active" aria-label="Filtro de estado activo" />}
      </button>
      <div id={filtersId} className={'admin-inventory-filter-fields' + (filtersOpen ? ' is-open' : '')}>
        {onEstadoChange && <>
          <div className="sm:hidden">
            <SortSelect value={estado} onChange={onEstadoChange} options={estadoOptions} ariaLabel="Estado del vehículo" size="admin" icon={null} />
          </div>
          <div className="hidden sm:block">
            <SegmentedTabs tabs={estadoOptions} activeTab={estado} onChange={onEstadoChange} />
          </div>
        </>}
        <SortSelect value={sortBy} onChange={onSortChange} options={sortOptions} ariaLabel="Criterio de ordenamiento" size="admin" icon={null} />
      </div>
    </div>
  );
}
