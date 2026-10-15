import { useEffect, useState } from 'react';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import { useToast } from '../../contexts/ToastContext.jsx';
import { api } from '../../lib/apiClient.js';

export default function RateConfigModal({ onClose }) {
  const { usdToArsRate, updateUsdToArsRate } = useConfig();
  const { success, error } = useToast();
  const [newRate, setNewRate] = useState(String(usdToArsRate));
  const [updatingRate, setUpdatingRate] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !updatingRate) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, updatingRate]);

  const handleUpdateRate = async (e) => {
    e.preventDefault();
    if (!newRate) return;
    setUpdatingRate(true);
    try {
      await api.put('/api/config', { clave: 'usd_to_ars_rate', valor: newRate });
      updateUsdToArsRate(newRate);
      success('Cotización actualizada correctamente');
      onClose?.();
    } catch {
      error('Error al actualizar la cotización.');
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
      <div className="admin-modal-card relative w-full max-w-sm rounded-2xl bg-white dark:bg-dm-950 border border-slate-200 dark:border-dm-800 p-5 sm:p-6 shadow-xl">
        <h3 id="rate-config-title" className="text-lg font-semibold text-slate-900 dark:text-white mb-1">
          Cotización del Dólar
        </h3>
        <p className="text-sm text-slate-600 dark:text-dm-400 mb-4">
          Actual: <strong className="text-slate-900 dark:text-white">${usdToArsRate} ARS</strong>
        </p>

        <form onSubmit={handleUpdateRate}>
          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-700 dark:text-dm-300 mb-1">
              Nueva cotización
            </label>
            <input
              type="number"
              required
              min="1"
              step="1"
              inputMode="numeric"
              onKeyDown={(e) => {
                if (['e', 'E', '+', '-'].includes(e.key)) {
                  e.preventDefault();
                }
              }}
              onPaste={(e) => {
                const text = e.clipboardData?.getData('text') || '';
                if (/[eE+-]/.test(text)) {
                  e.preventDefault();
                  setNewRate(text.replace(/[^0-9]/g, ''));
                }
              }}
              value={newRate}
              onChange={(e) => setNewRate(e.target.value.replace(/[eE+-]/g, ''))}
              className="admin-input w-full rounded-xl border border-slate-300 dark:border-dm-700 bg-white dark:bg-dm-900 px-3 text-slate-800 dark:text-white focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20 disabled:opacity-60"
              disabled={updatingRate}
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary"
              disabled={updatingRate}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={updatingRate}
            >
              {updatingRate ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
