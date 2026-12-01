import { adminWork } from '../../services/adminWork.js';
import { vehicleKey } from '../../services/adminCommands.js';
import { useAdminWork } from '../../hooks/useAdminWork.js';
import { vehiclePhotoUrls } from '../../lib/photoDisplayUrl.js';
import type { FormEvent, PointerEvent } from 'react';
import type { CarOwner } from '../../../shared/carOwners.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, CarFront, Check, Loader2, X } from 'lucide-react';
import { CAR_OWNERS, isCarOwner } from '../../../shared/carOwners.js';
import { fetchUnassignedCars, getCachedUnassignedCars } from '../../services/carService.js';
import type { OwnerAssignmentReader } from '../../services/ownerAssignmentQueries.js';
import type { VehicleId } from '../../types/catalog.js';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { useScrollIsolation } from '../../hooks/useScrollIsolation.js';
import { subscribeToAdminInventory } from '../../services/adminInventoryEvents.js';
import './admin-owner-assignment.css';

interface OwnerAssignmentActions extends OwnerAssignmentReader {
  assign(id: VehicleId, owner: CarOwner, entity: string): Promise<unknown>;
}
function AssignmentPhoto({ source, nextSource, title }: { source: string; nextSource?: string; title: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  if (status === 'failed') return <button type="button" className="admin-owner-assignment-secondary touch-manipulation"
    onPointerDown={event => event.stopPropagation()} onClick={() => setStatus('loading')}>Reintentar foto</button>;
  return <>
    <img src={vehiclePhotoUrls.thumbnail(source)} fetchPriority="high" alt={title} draggable={false}
      onError={() => setStatus('failed')} onLoad={() => setStatus('ready')} />
    {status === 'ready' && nextSource && <link rel="preload" as="image" href={vehiclePhotoUrls.thumbnail(nextSource)} fetchPriority="low" />}
  </>;
}

const SWIPE_DISTANCE = 64;

const ownerAssignment: OwnerAssignmentActions = {
  peek: getCachedUnassignedCars,
  read: fetchUnassignedCars,
  assign: (id, owner, entity) => adminWork.enqueue({ kind: 'assign-owner', id, owner, entity, keys: [vehicleKey(id)] }),
};

export default function AdminOwnerAssignment({ onClose, actions = ownerAssignment }: {
  onClose: () => void; actions?: OwnerAssignmentActions;
}) {
  const [initial] = useState(() => {
    const fresh = actions.peek();
    return { cars: fresh ?? actions.peek({ allowStale: true }) ?? [], fresh: fresh !== null };
  });
  const [pendingCars, setCars] = useState(initial.cars);
  const work = useAdminWork();
  const cars = actions === ownerAssignment ? pendingCars.filter(car => !work.some(entry =>
    entry.status !== 'failed' && entry.command.kind === 'assign-owner' && entry.command.id === car.id)) : pendingCars;
  const [loading, setLoading] = useState(!initial.fresh);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [drafts, setDrafts] = useState<Record<string, { owner: CarOwner; entity: string }>>({});
  const [swiping, setSwiping] = useState(false);
  const [saved, setSaved] = useState(0);
  const [reload, setReload] = useState({ seq: 0, force: false });
  const refresh = (force: boolean) => setReload(previous => ({ seq: previous.seq + 1, force }));
  const dialogRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const firstOwnerRef = useRef<HTMLInputElement>(null);
  const entityRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);
  const gesture = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const exitAnimation = useRef<Animation | null>(null);
  const confirmedIds = useRef(new Set<string>());
  const car = cars[0];
  const carId = car?.id;
  const draft = carId == null ? undefined : drafts[String(carId)];
  const owner = draft?.owner ?? '';
  const entity = draft?.entity ?? '';
  const cover = car?.cover;
  const nextCover = cars[1]?.cover;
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
        const refreshed = new Map(remaining.map(item => [item.id, item]));
        const queue = previous.flatMap(item => {
          const current = refreshed.get(item.id);
          refreshed.delete(item.id);
          return current ? [current] : [];
        });
        return [...queue, ...refreshed.values()];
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

  // Limpiar el gesto de la ficha saliente antes de recibir eventos en la nueva.
  useLayoutEffect(() => {
    if (carId != null) firstOwnerRef.current?.focus({ preventScroll: true });
    return () => {
      gesture.current = null;
      exitAnimation.current?.cancel();
      exitAnimation.current = null;
    };
  }, [carId]);

  useEffect(() => {
    if (owner === 'Otra entidad') entityRef.current?.focus({ preventScroll: true });
  }, [owner]);

  const updateDraft = (nextOwner: CarOwner, nextEntity: string) => {
    setDrafts(previous => ({ ...previous, [String(carId)]: { owner: nextOwner, entity: nextEntity } }));
  };

  const navigateCar = (direction: 'next' | 'previous') => {
    if (savingRef.current || exitAnimation.current) return;
    setSaveError('');
    setCars(queue => {
      if (queue.length < 2 || queue[0].id !== carId) return queue;
      if (direction === 'previous') return [queue[queue.length - 1], ...queue.slice(0, -1)];
      return [...queue.slice(1), queue[0]];
    });
  };

  const startSwipe = (event: PointerEvent<HTMLDivElement>) => {
    if (cars.length < 2 || savingRef.current || exitAnimation.current || gesture.current || event.button !== 0) return;
    gesture.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.classList.add('is-dragging');
  };

  const moveCard = (event: PointerEvent<HTMLDivElement>) => {
    const start = gesture.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    const card = event.currentTarget;
    card.style.setProperty('--card-x', x + 'px');
    card.style.setProperty('--card-y', y + 'px');
    card.style.setProperty('--card-tilt', Math.max(-12, Math.min(12, x / 12)) + 'deg');
  };

  const finishSwipe = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const start = gesture.current;
    if (!start || start.pointerId !== event.pointerId) return;
    gesture.current = null;
    const card = event.currentTarget;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    const distance = Math.hypot(x, y);
    const transform = getComputedStyle(card).transform;
    card.classList.remove('is-dragging');
    for (const property of ['--card-x', '--card-y', '--card-tilt']) card.style.removeProperty(property);

    if (cancelled || distance < SWIPE_DISTANCE || savingRef.current || cars.length < 2) return;
    const direction = x > 0 && x >= Math.abs(y) ? 'previous' : 'next';
    if (!card.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      navigateCar(direction);
      return;
    }

    const travel = 1 + Math.max(card.offsetWidth, card.offsetHeight) / distance;
    const animation = card.animate([
      { transform, opacity: 1 },
      { transform: `translate3d(${x * travel}px, ${y * travel}px, 0) rotate(${Math.sign(x) * 15}deg)`, opacity: 0 },
    ], { duration: 180, easing: 'ease-in', fill: 'forwards' });
    exitAnimation.current = animation;
    setSwiping(true);
    void animation.finished.then(() => {
      exitAnimation.current = null;
      setSwiping(false);
      navigateCar(direction);
    }, () => setSwiping(false));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!car || !validOwner || savingRef.current || gesture.current || exitAnimation.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError('');
    try {
      await actions.assign(car.id, owner, entity);
      if (actions !== ownerAssignment) {
        confirmedIds.current.add(String(car.id));
        setCars(previous => previous.filter(item => item.id !== car.id));
      }
      setSaved(previous => previous + 1);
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
        {car && <span className="admin-owner-assignment-progress" role="status">{loading ? "Actualizando…" : `${cars.length} ${cars.length === 1 ? "pendiente" : "pendientes"}`}</span>}
        <button type="button" aria-label="Cerrar asignación" className="touch-manipulation" onClick={onClose} disabled={saving}><X size={20} /></button>
      </header>
      <div ref={contentRef} className="admin-owner-assignment-content" aria-busy={loading || saving}>
        {loadError && <div><p role="alert">{loadError}</p><button type="button" className="admin-owner-assignment-secondary touch-manipulation" onClick={() => refresh(true)}>Reintentar</button></div>}
        {loading && !car ? <p role="status" className="admin-owner-assignment-status"><Loader2 size={18} className="motion-safe:animate-spin" />Cargando vehículos…</p>
          : !car && loadError ? null
          : !car ? <div className="admin-owner-assignment-complete" role="status"><Check size={24} /><h4>Todos los vehículos tienen propietario</h4><p>{saved ? `${saved} ${saved === 1 ? 'vehículo asignado' : 'vehículos asignados'} en esta sesión.` : 'No hay vehículos pendientes de asignación.'}</p><button type="button" className="admin-owner-assignment-primary touch-manipulation" onClick={onClose}>Finalizar</button></div>
          : <form onSubmit={save}>
            <div className={swiping ? "admin-owner-assignment-stage is-swiping" : "admin-owner-assignment-stage"}>
              <div key={car.id} className="admin-owner-assignment-sheet" data-swipable={cars.length > 1 && !saving && !swiping}
                onPointerDown={startSwipe} onPointerMove={moveCard} onPointerUp={event => finishSwipe(event)}
                onPointerCancel={event => finishSwipe(event, true)} onLostPointerCapture={event => finishSwipe(event, true)}>
                <div className="admin-owner-assignment-photo">
                  {cover ? <AssignmentPhoto key={cover} source={cover} nextSource={nextCover} title={car.marca + ' ' + car.modelo} /> : <CarFront size={40} aria-label="Sin foto" />}
                </div>
                <div className="admin-owner-assignment-vehicle">
                  <h4>{car.marca} {car.modelo}</h4>
                  <p>{[car.anio, car.color, car.kilometros != null ? Number(car.kilometros).toLocaleString('es-AR') + ' km' : '', section].filter(Boolean).join(' · ')}</p>
                </div>
              </div>
            </div>
            <fieldset disabled={saving || swiping}>
              <legend className="sr-only">Propietario</legend>
              <div className="admin-owner-assignment-options">{CAR_OWNERS.map((label, index) => <label key={label} className={`touch-manipulation ${owner === label ? 'is-selected' : ''}`}>
                <input ref={index === 0 ? firstOwnerRef : undefined} type="radio" name="assignment-owner" value={label} checked={owner === label} onChange={() => updateDraft(label, entity)} required />
                <span>{label}</span>
              </label>)}</div>
              {owner === 'Otra entidad' && <div className="admin-owner-assignment-entity"><label htmlFor="assignment-entity">¿Cómo se llama la entidad?</label><input ref={entityRef} id="assignment-entity" type="text" value={entity} onChange={event => updateDraft('Otra entidad', event.target.value)} maxLength={100} autoComplete="organization" required /></div>}
            </fieldset>
            {saveError && <div className="admin-owner-assignment-error"><p role="alert">{saveError}</p><button type="button" className="admin-owner-assignment-secondary touch-manipulation" onClick={() => refresh(true)}>Actualizar pendientes</button></div>}
            <div className="admin-owner-assignment-actions">
              {cars.length > 1 && <button type="button" aria-label="Siguiente auto" onClick={() => navigateCar('next')} disabled={saving || swiping} className="admin-owner-assignment-secondary touch-manipulation">Pasar <ArrowRight size={15} aria-hidden="true" /></button>}
              <button type="submit" aria-label={cars.length === 1 ? 'Guardar y finalizar' : 'Guardar y siguiente'} className="admin-owner-assignment-primary touch-manipulation" disabled={!validOwner || saving || swiping}>
              Guardar
              </button>
            </div>
          </form>}
      </div>
    </div>
  </div>;
}
