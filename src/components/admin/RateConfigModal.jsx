import { useEffect, useRef, useState } from 'react';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import { api } from '../../lib/apiClient.js';

export default function RateConfigModal({ onClose }) {
  const { usdToArsRate, refreshConfig } = useConfig();
  const [newRate, setNewRate] = useState(String(usdToArsRate));
  const [updatingRate, setUpdatingRate] = useState(false);
  const [rateNotice, setRateNotice] = useState(null); // null | 'success' | 'error'
  const closeTimerRef = useRef(null);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !updatingRate) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, updatingRate]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleUpdateRate = async (e) => {
    e.preventDefault();
    if (!newRate) return;
    setUpdatingRate(true);
    setRateNotice(null);
    try {
      await api.put('/api/config', { clave: 'usd_to_ars_rate', valor: newRate });
      await refreshConfig();
      setRateNotice('success');
      closeTimerRef.current = setTimeout(() => onClose?.(), 1200);
    } catch {
      setRateNotice('error');
    } finally {
      setUpdatingRate(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rate-config-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        onClick={() => !updatingRate && onClose?.()}
      />
      <div className="relative w-full max-w-sm rounded-2xl bg-white dark:bg-dm-950 border border-slate-200 dark:border-dm-800 p-6 shadow-xl">
        <h3 id="rate-config-title" className="text-lg font-semibold text-slate-900 dark:text-white mb-1">
          Actualizar Cotización
        </h3>
        <p className="text-sm text-slate-600 dark:text-dm-400 mb-4">
          La cotización actual es de{' '}
          <strong className="text-slate-900 dark:text-white">${usdToArsRate} ARS</strong>.{' '}
          Se usa para ordenar el catálogo por precio.
        </p>

        <form onSubmit={handleUpdateRate}>
          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-700 dark:text-dm-300 mb-1">
              Nueva Cotización (1 USD = X ARS)
            </label>
            <input
              type="number"
              required
              min="1"
              step="1"
              value={newRate}
              onChange={(e) => setNewRate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-dm-700 bg-white dark:bg-dm-900 px-3 py-2 text-sm text-slate-800 dark:text-white focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20 disabled:opacity-60"
              disabled={updatingRate}
              autoFocus
            />
          </div>

          {rateNotice === 'success' && (
            <p className="mb-3 text-sm font-medium text-emerald-600 dark:text-emerald-400">
              ¡Cotización actualizada correctamente!
            </p>
          )}
          {rateNotice === 'error' && (
            <p className="mb-3 text-sm font-medium text-rose-600 dark:text-rose-400">
              Hubo un error al actualizar. Intentá de nuevo.
            </p>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-100 dark:hover:bg-dm-800 transition disabled:opacity-60"
              disabled={updatingRate}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-slate-900 dark:bg-accent-500 px-4 py-2 text-sm font-semibold text-white dark:text-dm-950 hover:bg-slate-800 dark:hover:bg-accent-400 transition disabled:opacity-50"
              disabled={updatingRate}
            >
              {updatingRate ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
