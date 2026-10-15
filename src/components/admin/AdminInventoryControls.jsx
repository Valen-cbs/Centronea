import { useId, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import SortSelect from '../SortSelect.jsx';

export default function AdminInventoryControls({ estado, onEstadoChange, estadoOptions, sortBy, onSortChange, sortOptions }) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const hasActiveFilters = (onEstadoChange && estado !== 'Todos') || sortBy !== sortOptions[0]?.value;
  return (
    <div className={'admin-inventory-controls' + (!onEstadoChange ? ' admin-inventory-controls-sort-only' : '')}>
      <button type="button" className={'admin-mobile-filter-toggle' + (hasActiveFilters ? ' is-active' : '')} aria-label={filtersOpen ? 'Ocultar filtros' : 'Mostrar filtros'} aria-expanded={filtersOpen} aria-controls={filtersId} onClick={() => setFiltersOpen(open => !open)}>
        <SlidersHorizontal aria-hidden="true" /><span>Filtros</span>{hasActiveFilters && <span className="admin-filter-active" aria-label="Filtros activos" />}
      </button>
      <div id={filtersId} className={'admin-inventory-filter-fields' + (filtersOpen ? ' is-open' : '')}>
        {onEstadoChange && <div className="admin-inventory-filter-field">
          <span>Estado</span>
          <SortSelect value={estado} onChange={onEstadoChange} options={estadoOptions} ariaLabel="Estado del vehículo" size="admin" icon={null} />
        </div>}
        <div className="admin-inventory-filter-field">
          <span>Ordenar por</span>
          <SortSelect value={sortBy} onChange={onSortChange} options={sortOptions} ariaLabel="Criterio de ordenamiento" size="admin" icon={null} />
        </div>
      </div>
    </div>
  );
}
