import type { FormEvent } from 'react';
import type { CarOwner } from '../../../shared/carOwners.js';
import { useEffect, useRef, useState } from 'react';
import { CarFront, Check, Loader2, X } from 'lucide-react';
import { CAR_OWNERS, isCarOwner } from '../../../shared/carOwners.js';
import { assignCarOwner, fetchUnassignedCars, getCachedUnassignedCars } from '../../services/carService.js';
import { useToast } from '../../contexts/ToastContext.jsx';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { useScrollIsolation } from '../../hooks/useScrollIsolation.js';
import './admin-owner-assignment.css';

export default function AdminOwnerAssignment({ onClose }: { onClose: () => void }) {
  const [initialCars] = useState(getCachedUnassignedCars);
  const [cars, setCars] = useState(() => initialCars ?? []);
  const [loading, setLoading] = useState(initialCars === null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [owner, setOwner] = useState<CarOwner | ''>('');
  const [entity, setEntity] = useState('');
  const [saved, setSaved] = useState(0);
  const [reload, setReload] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const firstOwnerRef = useRef<HTMLInputElement>(null);
  const entityRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);
  const toast = useToast();
  const car = cars[0];
  const cover = Array.isArray(car?.fotos) && typeof car.fotos[0] === 'string' ? car.fotos[0] : undefined;
  const validOwner = isCarOwner(owner) && (owner !== 'Otra entidad' || Boolean(entity.trim()));

  useDialogFocus({ isOpen: true, dialogRef, onClose, canClose: !saving });
  useScrollIsolation({ containerRef: dialogRef, scrollableRef: contentRef, isActive: true });

  useEffect(() => {
    if (reload === 0 && initialCars !== null) return;
    let active = true;
    setLoading(true);
    setLoadError('');
    fetchUnassignedCars({ force: reload > 0 }).then(data => {
      if (!active) return;
      setCars(data);
      setOwner('');
      setEntity('');
      setSaveError('');
    }).catch((error: unknown) => {
      if (active) setLoadError((error instanceof Error && error.message) || 'No se pudieron cargar los vehículos pendientes.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialCars, reload]);

  useEffect(() => {
    if (car) firstOwnerRef.current?.focus({ preventScroll: true });
  }, [car]);

  useEffect(() => {
    if (owner === 'Otra entidad') entityRef.current?.focus({ preventScroll: true });
  }, [owner]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!car || !validOwner || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError('');
    try {
      await assignCarOwner(car.id, owner, entity);
      setCars(previous => previous.filter(item => item.id !== car.id));
      setSaved(previous => previous + 1);
      setOwner('');
      setEntity('');
      toast.success(cars.length === 1 ? 'Todos los vehículos tienen propietario' : 'Propietario asignado correctamente');
    } catch (error) {
      setSaveError((error instanceof Error && error.message) || 'No se pudo guardar el propietario. Reintentá.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const section = car?.deleted_at ? 'Papelera' : car?.sold_at || car?.estado === 'Vendido' ? 'Vendido' : 'Publicado';

  return <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="owner-assignment-title" tabIndex={-1}
    className="admin-owner-assignment-overlay" onClick={event => { if (event.target === event.currentTarget && !savingRef.current) onClose(); }}>
    <div className="admin-owner-assignment-card">
      <header className="admin-owner-assignment-header">
        <h3 id="owner-assignment-title">Asignar propietarios</h3>
        <button type="button" aria-label="Cerrar asignación" className="touch-manipulation" onClick={onClose} disabled={saving}><X size={20} /></button>
      </header>
      <div ref={contentRef} className="admin-owner-assignment-content" aria-busy={loading || saving}>
        {loading ? <p role="status" className="admin-owner-assignment-status"><Loader2 size={18} className="motion-safe:animate-spin" />Cargando vehículos…</p>
          : loadError ? <div><p role="alert">{loadError}</p><button type="button" className="admin-owner-assignment-secondary touch-manipulation" onClick={() => setReload(value => value + 1)}>Reintentar</button></div>
          : !car ? <div className="admin-owner-assignment-complete" role="status"><Check size={24} /><h4>Todos los vehículos tienen propietario</h4><p>{saved ? `${saved} ${saved === 1 ? 'vehículo asignado' : 'vehículos asignados'} en esta sesión.` : 'No hay vehículos pendientes de asignación.'}</p><button type="button" className="admin-owner-assignment-primary touch-manipulation" onClick={onClose}>Finalizar</button></div>
          : <form onSubmit={save}>
            <p className="admin-owner-assignment-progress" role="status">{saved} asignados · {cars.length} {cars.length === 1 ? 'pendiente' : 'pendientes'}</p>
            <div className="admin-owner-assignment-photo">
              {cover ? <img key={car.id} src={cover} alt={`${car.marca} ${car.modelo}`} /> : <CarFront size={40} aria-label="Sin foto" />}
            </div>
            <div className="admin-owner-assignment-vehicle"><h4>{car.marca} {car.modelo}</h4><p>{[car.anio, car.color, car.kilometros != null ? `${Number(car.kilometros).toLocaleString('es-AR')} km` : '', section].filter(Boolean).join(' · ')}</p></div>
            <fieldset disabled={saving}>
              <legend>Propietario</legend>
              <div className="admin-owner-assignment-options">{CAR_OWNERS.map((label, index) => <label key={label} className={`touch-manipulation ${owner === label ? 'is-selected' : ''}`}>
                <input ref={index === 0 ? firstOwnerRef : undefined} type="radio" name="assignment-owner" value={label} checked={owner === label} onChange={() => setOwner(label)} required />
                <span>{label}</span>
              </label>)}</div>
              {owner === 'Otra entidad' && <div className="admin-owner-assignment-entity"><label htmlFor="assignment-entity">¿Cómo se llama la entidad?</label><input ref={entityRef} id="assignment-entity" type="text" value={entity} onChange={event => setEntity(event.target.value)} maxLength={100} autoComplete="organization" required /></div>}
            </fieldset>
            {saveError && <div className="admin-owner-assignment-error"><p role="alert">{saveError}</p><button type="button" className="admin-owner-assignment-secondary touch-manipulation" onClick={() => setReload(value => value + 1)}>Actualizar pendientes</button></div>}
            <button type="submit" className="admin-owner-assignment-primary touch-manipulation" disabled={!validOwner || saving}>
              {saving && <Loader2 size={16} className="motion-safe:animate-spin" />}{saving ? 'Guardando…' : cars.length === 1 ? 'Guardar y finalizar' : 'Guardar y siguiente'}
            </button>
          </form>}
      </div>
    </div>
  </div>;
}
