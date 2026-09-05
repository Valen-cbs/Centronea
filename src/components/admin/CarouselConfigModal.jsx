import { useState, useEffect, useMemo } from 'react';
import { Search, X } from 'lucide-react';
import { useAutosCatalog } from '../../hooks/useAutosCatalog.js';

export default function CarouselConfigModal({ onClose }) {
  const { autos, loading } = useAutosCatalog({ pageSize: 100, sortBy: 'price_desc' });
  const [selectedCars, setSelectedCars] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [saveStatus, setSaveStatus] = useState(null); // null | 'success' | 'error'

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('centronea_hero_cars'));
      if (Array.isArray(stored) && stored.length > 0) setSelectedCars(stored);
    } catch {}
  }, []);

  const filteredAutos = useMemo(() => {
    if (!searchQuery.trim()) return autos;
    const q = searchQuery.toLowerCase().trim();
    return autos.filter(
      (a) =>
        a.marca?.toLowerCase().includes(q) ||
        a.modelo?.toLowerCase().includes(q) ||
        String(a.anio)?.includes(q),
    );
  }, [autos, searchQuery]);

  const toggleCar = (car) => {
    setSelectedCars((prev) => {
      const isSelected = prev.some((p) => p.id === car.id);
      if (isSelected) return prev.filter((p) => p.id !== car.id);
      if (prev.length >= 5) return prev; // silently cap at 5
      return [...prev, car];
    });
  };

  const handleSave = () => {
    if (selectedCars.length > 0 && selectedCars.length < 3) {
      setSaveStatus('error');
      return;
    }
    try {
      localStorage.setItem('centronea_hero_cars', JSON.stringify(selectedCars));
      setSaveStatus('success');
      setTimeout(onClose, 900);
    } catch {
      setSaveStatus('error');
    }
  };

  const handleClear = () => {
    localStorage.removeItem('centronea_hero_cars');
    setSelectedCars([]);
    setSaveStatus('default');
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl flex flex-col rounded-2xl bg-white dark:bg-dm-950 shadow-xl border border-slate-200 dark:border-dm-800 max-h-[88vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Configurar Carrusel</h3>
            <p className="text-sm text-slate-500 dark:text-dm-400 mt-0.5">
              Selecciona entre 3 y 5 autos.{' '}
              <span className={`font-semibold ${selectedCars.length >= 5 ? 'text-accent-600 dark:text-accent-400' : 'text-slate-700 dark:text-dm-200'}`}>
                {selectedCars.length}/5
              </span>{' '}
              seleccionados.
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-dm-800 dark:text-dm-400 dark:hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="px-6 pb-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-dm-500 pointer-events-none" />
            <input
              type="text"
              placeholder="Filtrar por marca, modelo o año..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 pl-10 pr-4 py-2 text-sm text-slate-800 dark:text-dm-100 placeholder:text-slate-400 dark:placeholder:text-dm-500 outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20"
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-6 pb-4 space-y-1.5">
          {loading ? (
            <p className="text-center text-sm py-6 text-slate-500 dark:text-dm-400">Cargando vehículos...</p>
          ) : filteredAutos.length === 0 ? (
            <p className="text-center text-sm py-6 text-slate-500 dark:text-dm-400">No se encontraron vehículos.</p>
          ) : (
            filteredAutos.map((car) => {
              const isSelected = selectedCars.some((p) => p.id === car.id);
              const isDisabled = !isSelected && selectedCars.length >= 5;
              return (
                <label
                  key={car.id}
                  className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-accent-50 border-accent-400 dark:bg-accent-500/10 dark:border-accent-500/50'
                      : isDisabled
                      ? 'opacity-40 cursor-not-allowed bg-white border-slate-200 dark:bg-dm-900 dark:border-dm-800'
                      : 'bg-white border-slate-200 dark:bg-dm-900 dark:border-dm-800 hover:bg-slate-50 dark:hover:bg-dm-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    disabled={isDisabled}
                    onChange={() => !isDisabled && toggleCar(car)}
                    className="w-4 h-4 rounded accent-amber-500 dark:bg-dm-800"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {car.marca} {car.modelo}{' '}
                      <span className="font-normal text-slate-500 dark:text-dm-400">({car.anio})</span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-dm-400 mt-0.5">
                      {car.precio_ars ? `$${Number(car.precio_ars).toLocaleString('es-AR')} ARS` : car.precio ? `US$ ${Number(car.precio).toLocaleString('es-AR')}` : 'Sin precio'}
                    </p>
                  </div>
                  {isSelected && (
                    <span className="text-[10px] font-bold uppercase tracking-wide text-accent-600 dark:text-accent-400">✓</span>
                  )}
                </label>
              );
            })
          )}
        </div>

        {/* Status message */}
        {saveStatus === 'error' && (
          <p className="px-6 pb-2 text-sm font-medium text-rose-600 dark:text-rose-400">
            Debes seleccionar entre 3 y 5 autos, o ninguno para usar los más caros.
          </p>
        )}
        {saveStatus === 'success' && (
          <p className="px-6 pb-2 text-sm font-medium text-emerald-600 dark:text-emerald-400">
            ¡Carrusel actualizado correctamente!
          </p>
        )}
        {saveStatus === 'default' && (
          <p className="px-6 pb-2 text-sm font-medium text-slate-500 dark:text-dm-400">
            Selección borrada — se usarán los 3 autos más caros por defecto.
          </p>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 dark:border-dm-800 px-6 py-4">
          <button
            type="button"
            onClick={handleClear}
            className="text-sm font-medium text-slate-500 dark:text-dm-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
          >
            Restablecer por defecto
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-100 dark:hover:bg-dm-800 transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-accent-500 hover:bg-accent-600 px-4 py-2 text-sm font-semibold text-white dark:text-dm-950 shadow-md shadow-accent-500/20 transition"
            >
              Guardar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
