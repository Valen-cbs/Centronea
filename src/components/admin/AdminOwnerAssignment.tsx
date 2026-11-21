import type { FormEvent } from 'react';
import type { CarOwner } from '../../../shared/carOwners.js';
import { useEffect, useRef, useState } from 'react';
import { CarFront, Check, Loader2, X } from 'lucide-react';
import { CAR_OWNERS, isCarOwner } from '../../../shared/carOwners.js';
import { assignCarOwner, fetchUnassignedCars, getCachedUnassignedCars } from '../../services/carService.js';
import type { OwnerAssignmentCandidate } from '../../services/ownerAssignmentQueries.js';
import type { CachePeekOptions } from '../../lib/readCache.js';
import type { VehicleId } from '../../types/catalog.js';
import { useToast } from '../../contexts/ToastContext.jsx';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { useScrollIsolation } from '../../hooks/useScrollIsolation.js';
import { subscribeToAdminInventory } from '../../services/adminInventoryEvents.js';
import './admin-owner-assignment.css';

interface OwnerAssignmentActions {
  peek(options?: CachePeekOptions): OwnerAssignmentCandidate[] | null;
  read(options?: { force?: boolean }): Promise<OwnerAssignmentCandidate[]>;
  assign(id: VehicleId, owner: CarOwner, entity: string): Promise<unknown>;
}
const ownerAssignment: OwnerAssignmentActions = { peek: getCachedUnassignedCars, read: fetchUnassignedCars, assign: assignCarOwner };

export default function AdminOwnerAssignment({ onClose, actions = ownerAssignment }: {
  onClose: () => void; actions?: OwnerAssignmentActions;
}) {
  const [initial] = useState(() => {
    const fresh = actions.peek();
    return { cars: fresh ?? actions.peek({ allowStale: true }) ?? [], fresh: fresh !== null };
  });
  const [cars, setCars] = useState(initial.cars);
  const [loading, setLoading] = useState(!initial.fresh);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [selection, setSelection] = useState<{ carId: VehicleId; owner: CarOwner } | null>(null);
  const [entity, setEntity] = useState('');
  const [saved, setSaved] = useState(0);
  const [reload, setReload] = useState({ seq: 0, force: false });
  const refresh = (force: boolean) => setReload(previous => ({ seq: previous.seq + 1, force }));
  const dialogRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const firstOwnerRef = useRef<HTMLInputElement>(null);
  const entityRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);
  const confirmedIds = useRef(new Set<string>());
  const toast = useToast();
  const car = cars[0];
  const carId = car?.id;
  const owner = selection && selection.carId === carId ? selection.owner : '';
  const cover = Array.isArray(car?.fotos) && typeof car.fotos[0] === 'string' ? car.fotos[0] : undefined;
  const validOwner = isCarOwner(owner) && (owner !== 'Otra entidad' || Boolean(entity.trim()));

  useDialogFocus({ isOpen: true, dialogRef, onClose, canClose: !saving });
  useScrollIsolation({ containerRef: dialogRef, scrollableRef: contentRef, isActive: true });

  useEffect(() => {
    if (reload.seq === 0 && initial.fresh) return;
    let active = true;
    setLoadError('');
    if (reload.force) setSaveError('');
    setLoading(true);
    actions.read({ force: reload.force }).then(data => {
      if (!active) return;
      const remaining = data.filter(item => !confirmedIds.current.has(String(item.id)));
      setCars(previous => {
        const keep = previous[0];
        const current = keep && remaining.find(item => item.id === keep.id);
        return current ? [current, ...remaining.filter(item => item !== current)] : remaining;
      });
    }).catch((error: unknown) => {
      if (active) setLoadError((error instanceof Error && error.message) || 'No se pudieron cargar los vehículos pendientes.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [actions, initial.fresh, reload]);

  useEffect(() => subscribeToAdminInventory(() => {
    if (!savingRef.current && actions.peek() == null) {
      setReload(previous => ({ seq: previous.seq + 1, force: false }));
    }
  }), [actions]);

  useEffect(() => {
    setSelection(null);
    setEntity('');
    if (carId != null) firstOwnerRef.current?.focus({ preventScroll: true });
  }, [carId]);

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
      await actions.assign(car.id, owner, entity);
      confirmedIds.current.add(String(car.id));
      setCars(previous => previous.filter(item => item.id !== car.id));
      setSaved(previous => previous + 1);
      setSelection(null);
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
        {loadError && <div><p role="alert">{loadError}</p><button type="button" className="admin-owner-assignment-secondary touch-manipulation" onClick={() => refresh(true)}>Reintentar</button></div>}
        {loading && !car ? <p role="status" className="admin-owner-assignment-status"><Loader2 size={18} className="motion-safe:animate-spin" />Cargando vehículos…</p>
          : !car && loadError ? null
          : !car ? <div className="admin-owner-assignment-complete" role="status"><Check size={24} /><h4>Todos los vehículos tienen propietario</h4><p>{saved ? `${saved} ${saved === 1 ? 'vehículo asignado' : 'vehículos asignados'} en esta sesión.` : 'No hay vehículos pendientes de asignación.'}</p><button type="button" className="admin-owner-assignment-primary touch-manipulation" onClick={onClose}>Finalizar</button></div>
          : <form onSubmit={save}>
            <p className="admin-owner-assignment-progress" role="status">{loading ? 'Actualizando pendientes…' : `${saved} asignados · ${cars.length} ${cars.length === 1 ? 'pendiente' : 'pendientes'}`}</p>
            <div className="admin-owner-assignment-photo">
              {cover ? <img key={car.id} src={cover} alt={`${car.marca} ${car.modelo}`} /> : <CarFront size={40} aria-label="Sin foto" />}
            </div>
            <div className="admin-owner-assignment-vehicle"><h4>{car.marca} {car.modelo}</h4><p>{[car.anio, car.color, car.kilometros != null ? `${Number(car.kilometros).toLocaleString('es-AR')} km` : '', section].filter(Boolean).join(' · ')}</p></div>
            <fieldset disabled={saving}>
              <legend>Propietario</legend>
              <div className="admin-owner-assignment-options">{CAR_OWNERS.map((label, index) => <label key={label} className={`touch-manipulation ${owner === label ? 'is-selected' : ''}`}>
                <input ref={index === 0 ? firstOwnerRef : undefined} type="radio" name="assignment-owner" value={label} checked={owner === label} onChange={() => setSelection({ carId: car.id, owner: label })} required />
                <span>{label}</span>
              </label>)}</div>
              {owner === 'Otra entidad' && <div className="admin-owner-assignment-entity"><label htmlFor="assignment-entity">¿Cómo se llama la entidad?</label><input ref={entityRef} id="assignment-entity" type="text" value={entity} onChange={event => setEntity(event.target.value)} maxLength={100} autoComplete="organization" required /></div>}
            </fieldset>
            {saveError && <div className="admin-owner-assignment-error"><p role="alert">{saveError}</p><button type="button" className="admin-owner-assignment-secondary touch-manipulation" onClick={() => refresh(true)}>Actualizar pendientes</button></div>}
            <button type="submit" className="admin-owner-assignment-primary touch-manipulation" disabled={!validOwner || saving}>
              {saving && <Loader2 size={16} className="motion-safe:animate-spin" />}{saving ? 'Guardando…' : cars.length === 1 ? 'Guardar y finalizar' : 'Guardar y siguiente'}
            </button>
          </form>}
      </div>
    </div>
  </div>;
}
