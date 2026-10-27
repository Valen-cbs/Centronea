import { useEffect, useRef, useState } from 'react';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import { useToast } from '../../contexts/ToastContext.jsx';
import { api } from '../../lib/apiClient.js';
import { ChevronUp, ChevronDown, Loader2, X } from 'lucide-react';
import './rate-config.css';

export default function RateConfigModal({ onClose }) {
  const { usdToArsRate, updateUsdToArsRate } = useConfig();
  const { success, error } = useToast();
  const cardRef = useRef(null);
  const inputRef = useRef(null);
  const drag = useRef(null);
  const previousFocus = useRef(document.activeElement);
  const [newRate, setNewRate] = useState(String(usdToArsRate));
  const [updatingRate, setUpdatingRate] = useState(false);

  const validRate = Number.isInteger(Number(newRate)) && Number(newRate) >= 1;
  const changed = Number(newRate) !== Number(usdToArsRate);
  const adjustRate = delta => setNewRate(value => String(Math.max(1, (Number(value) || 1) + delta)));

  useEffect(() => {
    const opener = previousFocus.current;
    return () => { if (opener instanceof HTMLElement) opener.focus({ preventScroll: true }); };
  }, []);

  useEffect(() => {
    const handleKeyDown = e => {
      if (e.key === 'Escape' && !updatingRate) onClose?.();
      if (e.key !== 'Tab') return;
      const controls = cardRef.current?.querySelectorAll('button:not(:disabled), input:not(:disabled)');
      if (!controls?.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, updatingRate]);

  const handleUpdateRate = async e => {
    e.preventDefault();
    if (!validRate || !changed || updatingRate) return;
    setUpdatingRate(true);
    try {
      const result = await api.put('/api/config', { clave: 'usd_to_ars_rate', valor: newRate });
      updateUsdToArsRate(newRate, result?.version ?? null);
      success('Cotización actualizada correctamente');
      onClose?.();
    } catch {
      error('Error al actualizar la cotización.');
    } finally {
      setUpdatingRate(false);
    }
  };

  return (
    <div className="rate-config-overlay" role="dialog" aria-modal="true" aria-labelledby="rate-config-title">
      <div className="rate-config-backdrop" onClick={() => !updatingRate && onClose?.()} />
      <div ref={cardRef} className="rate-config-card">
        <header className="rate-config-header">
          <h3 id="rate-config-title">Cotización del dólar</h3>
          <button type="button" onClick={onClose} disabled={updatingRate} className="rate-config-close touch-manipulation" aria-label="Cerrar cotización"><X size={18} /></button>
        </header>
        <form onSubmit={handleUpdateRate}>
          <label htmlFor="rate-config-input" className="rate-config-label">Pesos por 1 USD</label>
          <div className="rate-config-wheel">
            <button type="button" className="rate-wheel-step touch-manipulation" aria-label="Aumentar cotización" disabled={updatingRate} onClick={() => adjustRate(1)}><ChevronUp size={15} aria-hidden="true" /><span aria-hidden="true">{(Number(newRate) || 1) + 1}</span></button>
            <div className="rate-config-field" onPointerDown={event => {
              if (updatingRate || event.button > 0) return;
              event.preventDefault();
              event.currentTarget.setPointerCapture?.(event.pointerId);
              drag.current = { y: event.clientY, value: Number(newRate) || 1, moved: false };
            }} onPointerMove={event => {
              if (!drag.current) return;
              const distance = drag.current.y - event.clientY;
              if (Math.abs(distance) < 8 && !drag.current.moved) return;
              drag.current.moved = true;
              setNewRate(String(Math.max(1, drag.current.value + Math.round(distance / 12))));
            }} onPointerUp={() => {
              if (drag.current && !drag.current.moved) inputRef.current?.focus({ preventScroll: true });
              drag.current = null;
            }} onPointerCancel={() => { drag.current = null; }}>
              <span aria-hidden="true">$</span>
              <input ref={inputRef} id="rate-config-input" type="text" role="spinbutton" aria-label="Nueva cotización" aria-valuemin={1} aria-valuenow={validRate ? Number(newRate) : undefined} required inputMode="numeric" pattern="[0-9]+" value={newRate} onChange={e => setNewRate(e.target.value.replace(/[^0-9]/g, ''))} onKeyDown={event => {
                if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); adjustRate(event.key === 'ArrowUp' ? 1 : -1); }
              }} disabled={updatingRate} autoComplete="off" />
              <span>ARS</span>
            </div>
            <button type="button" className="rate-wheel-step touch-manipulation" aria-label="Disminuir cotización" disabled={updatingRate || Number(newRate) <= 1} onClick={() => adjustRate(-1)}><span aria-hidden="true">{Math.max(1, (Number(newRate) || 1) - 1)}</span><ChevronDown size={15} aria-hidden="true" /></button>
          </div>
          <p className="rate-config-hint">Deslizá para ajustar o tocá el número para escribir.</p>
          <div className="rate-config-actions">
            <button type="button" onClick={onClose} className="btn-secondary touch-manipulation" disabled={updatingRate}>Cancelar</button>
            <button type="submit" className="btn-primary touch-manipulation" disabled={updatingRate || !validRate || !changed}>{updatingRate && <Loader2 size={16} className="animate-spin" />}<span>{updatingRate ? 'Guardando…' : 'Guardar'}</span></button>
          </div>
        </form>
      </div>
    </div>
  );
}
