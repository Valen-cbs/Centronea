import type { ClipboardEvent, KeyboardEvent, PointerEvent, Ref } from 'react';
import type { CarFormValues } from '../../lib/carFormState.js';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, GripHorizontal } from 'lucide-react';
import CarFieldSelect from './CarFieldSelect.jsx';
import { CAR_OWNERS } from '../../../shared/carOwners.js';

/**
 * CarFieldsGrid - Componente reutilizable para los campos del vehículo.
 * Cumple con SOLID (SRP): Solo se encarga de renderizar la cuadrícula de inputs,
 * sus estados de error inline y asociar las referencias para foco automático.
 */
/**
 * @param {{values: Record<string, string|number> & {combustible?: string, transmision?: string, tipo_vehiculo?: string, estado?: string}, errors?: Record<string, string>, onChange: (field: string, value: string) => void, refs?: Partial<Record<'marca'|'modelo'|'color'|'ubicacion'|'anio'|'kilometros'|'precio', import('react').Ref<HTMLInputElement>> & Record<'combustible'|'transmision'|'tipo_vehiculo'|'estado', import('react').Ref<HTMLButtonElement>>>}} props
 */
export default function CarFieldsGrid({
  values,
  errors = {},
  onChange,
  refs = {},
}: {
  values: CarFormValues; errors?: Record<string, string>;
  onChange: (field: keyof CarFormValues, value: string) => void;
  refs?: Partial<Record<'marca' | 'modelo' | 'color' | 'ubicacion' | 'anio' | 'kilometros' | 'precio', Ref<HTMLInputElement>> &
    Record<'combustible' | 'transmision' | 'tipo_vehiculo' | 'estado', Ref<HTMLButtonElement>>>;
}) {
  const formId = useId();
  const fieldId = (field: string) => `${formId}-${field}`;
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const resizeStartRef = useRef<{ pointerId: number; y: number; height: number } | null>(null);
  const entityInputRef = useRef<HTMLInputElement>(null);
  const focusEntityRef = useRef(false);
  const [descriptionHeight, setDescriptionHeight] = useState(112);

  useLayoutEffect(() => {
    if (!focusEntityRef.current) return;
    focusEntityRef.current = false;
    if (values.propietario === 'Otra entidad') entityInputRef.current?.focus({ preventScroll: true });
  }, [values]);

  const maxDescriptionHeight = Math.max(96, Math.round(window.innerHeight * 0.65));
  const clampDescriptionHeight = (height: number) => Math.max(96, Math.min(maxDescriptionHeight, height));
  const startDescriptionResize = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || resizeStartRef.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeStartRef.current = { pointerId: event.pointerId, y: event.clientY, height: descriptionRef.current?.getBoundingClientRect().height ?? descriptionHeight };
  };
  const moveDescriptionResize = (event: PointerEvent<HTMLElement>) => {
    if (!resizeStartRef.current || resizeStartRef.current.pointerId !== event.pointerId) return;
    setDescriptionHeight(clampDescriptionHeight(resizeStartRef.current.height + event.clientY - resizeStartRef.current.y));
  };
  const stopDescriptionResize = (event: PointerEvent<HTMLElement>) => {
    if (!resizeStartRef.current || resizeStartRef.current.pointerId !== event.pointerId) return;
    resizeStartRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const adjustDescriptionHeight = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    setDescriptionHeight(current => clampDescriptionHeight(current + (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 48 : 16)));
  };

  const getFieldClass = (field: keyof CarFormValues) => {
    const isPrice = field === 'precio' || field === 'precio_ars';
    const paddingX = isPrice
      ? 'pl-8 sm:pl-9 pr-3 sm:pr-3.5'
      : 'px-3 sm:px-3.5';

    const base = `admin-input w-full rounded-xl border bg-white dark:bg-dm-950 ${paddingX} py-1.5 sm:py-2 text-slate-900 dark:text-white transition outline-none`;
    const isError = Boolean(errors[field]);
    if (isError) {
      return `${base} border-rose-500 focus:border-rose-600 focus:ring-2 focus:ring-rose-500/20 dark:border-rose-500 dark:focus:border-rose-400`;
    }
    return `${base} border-slate-200 dark:border-dm-700 focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20 dark:focus:border-accent-400`;
  };

  const handleNumberKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Bloquear caracteres de notación científica ('e', 'E') y signos ('+', '-')
    if (['e', 'E', '+', '-'].includes(e.key)) {
      e.preventDefault();
    }
  };

  const handleNumberPaste = (field: keyof CarFormValues) => (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData?.getData('text') || '';
    if (/[eE+-]/.test(text)) {
      e.preventDefault();
      const sanitized = text.replace(/[^0-9]/g, '');
      onChange(field, sanitized);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
        {/* Marca */}
        <div>
          <label htmlFor={fieldId('marca')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Marca <span className="text-rose-500">*</span>
          </label>
          <input id={fieldId('marca')}
            ref={refs.marca}
            type="text"
            value={values.marca || ''}
            onChange={(e) => onChange('marca', e.target.value)}
            className={getFieldClass('marca')}
            aria-invalid={Boolean(errors.marca)}
          />
          {errors.marca && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in duration-150">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errors.marca}</span>
            </p>
          )}
        </div>

        {/* Modelo */}
        <div>
          <label htmlFor={fieldId('modelo')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Modelo y Versión <span className="text-rose-500">*</span>
          </label>
          <input id={fieldId('modelo')}
            ref={refs.modelo}
            type="text"
            value={values.modelo || ''}
            onChange={(e) => onChange('modelo', e.target.value)}
            className={getFieldClass('modelo')}
            aria-invalid={Boolean(errors.modelo)}
          />
          {errors.modelo && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in duration-150">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errors.modelo}</span>
            </p>
          )}
        </div>

        {/* Año */}
        <div>
          <label htmlFor={fieldId('anio')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Año <span className="text-rose-500">*</span>
          </label>
          <input id={fieldId('anio')}
            ref={refs.anio}
            type="number"
            min="1900"
            max="2100"
            step="1"
            inputMode="numeric"
            onKeyDown={handleNumberKeyDown}
            onPaste={handleNumberPaste('anio')}
            value={values.anio !== undefined && values.anio !== null ? values.anio : ''}
            onChange={(e) => onChange('anio', e.target.value.replace(/[eE+-]/g, ''))}
            className={getFieldClass('anio')}
            aria-invalid={Boolean(errors.anio)}
          />
          {errors.anio && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in duration-150">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errors.anio}</span>
            </p>
          )}
        </div>

        {/* Tipo de vehículo: clasificación para los filtros de la landing */}
        <div>
          <label htmlFor={fieldId('tipo_vehiculo')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Tipo de vehículo <span className="text-rose-500">*</span>
          </label>
          <CarFieldSelect id={fieldId('tipo_vehiculo')} label="Tipo de vehículo" ref={refs.tipo_vehiculo}
            value={values.tipo_vehiculo || 'auto'} onChange={value => onChange('tipo_vehiculo', value)}
            className={getFieldClass('tipo_vehiculo')} invalid={Boolean(errors.tipo_vehiculo)}
            options={[{ value: 'auto', label: 'Auto' }, { value: 'moto', label: 'Moto' }, { value: 'camioneta', label: 'Camioneta' }, { value: 'utilitario', label: 'Utilitario' }]} />
          {errors.tipo_vehiculo && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.tipo_vehiculo}</p>}
        </div>

        {/* Estado */}
        <div>
          <label htmlFor={fieldId('estado')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Estado <span className="text-rose-500">*</span>
          </label>
          <CarFieldSelect id={fieldId('estado')} label="Estado" ref={refs.estado}
            value={values.estado || 'Usado'} onChange={value => onChange('estado', value)}
            className={getFieldClass('estado')} invalid={Boolean(errors.estado)}
            options={[{ value: 'Usado', label: 'Usado' }, { value: 'Nuevo', label: 'Nuevo (0km)' }, { value: 'Reservado', label: 'Reservado' }]} />
        </div>

        {/* Kilómetros */}
        <div>
          <label htmlFor={fieldId('kilometros')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Kilómetros <span className="text-rose-500">*</span>
          </label>
          <input id={fieldId('kilometros')}
            ref={refs.kilometros}
            required
            aria-required="true"
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            onKeyDown={handleNumberKeyDown}
            onPaste={handleNumberPaste('kilometros')}
            value={values.kilometros !== undefined && values.kilometros !== null ? values.kilometros : ''}
            onChange={(e) => onChange('kilometros', e.target.value.replace(/[eE+-]/g, ''))}
            className={getFieldClass('kilometros')}
            aria-invalid={Boolean(errors.kilometros)}
          />
          {errors.kilometros && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in duration-150">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errors.kilometros}</span>
            </p>
          )}
        </div>

        {/* Combustible */}
        <div>
          <label htmlFor={fieldId('combustible')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Combustible
          </label>
          <CarFieldSelect id={fieldId('combustible')} label="Combustible" ref={refs.combustible}
            value={values.combustible || ''} onChange={value => onChange('combustible', value)}
            className={getFieldClass('combustible')} invalid={Boolean(errors.combustible)}
            options={[{ value: '', label: 'Sin especificar' }, { value: 'Nafta', label: 'Nafta' }, { value: 'Diésel', label: 'Diésel' }, { value: 'Híbrido', label: 'Híbrido' }, { value: 'Eléctrico', label: 'Eléctrico' }, { value: 'GNC', label: 'GNC' }]} />
        </div>

        {/* Transmisión */}
        <div>
          <label htmlFor={fieldId('transmision')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Transmisión
          </label>
          <CarFieldSelect id={fieldId('transmision')} label="Transmisión" ref={refs.transmision}
            value={values.transmision || ''} onChange={value => onChange('transmision', value)}
            className={getFieldClass('transmision')} invalid={Boolean(errors.transmision)}
            options={[{ value: '', label: 'Sin especificar' }, { value: 'Manual', label: 'Manual' }, { value: 'Automática', label: 'Automática' }, { value: 'Automática (CVT)', label: 'Automática (CVT)' }, { value: 'Automática (Secuencial)', label: 'Automática (Secuencial)' }]} />
        </div>

        {/* Color */}
        <div>
          <label htmlFor={fieldId('color')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Color <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional</span>
          </label>
          <input id={fieldId('color')}
            ref={refs.color}
            type="text"
            value={values.color || ''}
            onChange={(e) => onChange('color', e.target.value)}
            className={getFieldClass('color')}
            aria-invalid={Boolean(errors.color)}
          />
        </div>

        {/* Precio ARS */}
        <div>
          <label htmlFor={fieldId('precio_ars')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Precio (ARS) <span className="font-normal text-slate-400 dark:text-dm-400">· Opcional</span>
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs sm:text-sm font-semibold select-none">$</span>
            <input id={fieldId('precio_ars')}
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              onKeyDown={handleNumberKeyDown}
              onPaste={handleNumberPaste('precio_ars')}
              value={values.precio_ars !== undefined && values.precio_ars !== null ? values.precio_ars : ''}
              onChange={(e) => onChange('precio_ars', e.target.value.replace(/[eE+-]/g, ''))}
              className={`${getFieldClass('precio_ars')} font-semibold text-slate-900 dark:text-white`}
              aria-invalid={Boolean(errors.precio)}
            />
          </div>
        </div>

        {/* Precio USD */}
        <div>
          <label htmlFor={fieldId('precio')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Precio (USD) <span className="font-normal text-slate-400 dark:text-dm-400">· Opcional</span>
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs sm:text-sm font-semibold select-none">$</span>
            <input id={fieldId('precio')}
              ref={refs.precio}
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              onKeyDown={handleNumberKeyDown}
              onPaste={handleNumberPaste('precio')}
              value={values.precio !== undefined && values.precio !== null ? values.precio : ''}
              onChange={(e) => onChange('precio', e.target.value.replace(/[eE+-]/g, ''))}
              className={`${getFieldClass('precio')} font-semibold text-emerald-600 dark:text-emerald-400`}
              aria-invalid={Boolean(errors.precio)}
            />
          </div>
        </div>

        {/* Propietario */}
        <div>
          <label htmlFor={fieldId('propietario')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">Propietario</label>
          <CarFieldSelect id={fieldId('propietario')} label="Propietario"
            value={String(values.propietario || '')} onChange={value => {
              focusEntityRef.current = value === 'Otra entidad';
              onChange('propietario', value);
            }}
            className={getFieldClass('propietario')} invalid={Boolean(errors.propietario)}
            options={[{ value: '', label: 'Sin asignar' }, ...CAR_OWNERS.map(value => ({ value, label: value }))]} />
          {errors.propietario && <p className="mt-1 text-xs text-rose-600">{errors.propietario}</p>}
        {values.propietario === 'Otra entidad' && <div className="mt-2 motion-safe:animate-slide-in-right">
          <label htmlFor={fieldId('propietario_entidad')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">¿Cómo se llama la entidad?</label>
          <input ref={entityInputRef} id={fieldId('propietario_entidad')} type="text" required maxLength={100} autoComplete="organization"
            value={values.propietario_entidad || ''} onChange={event => onChange('propietario_entidad', event.target.value)}
            className={`${getFieldClass('propietario_entidad')} min-h-10`} aria-invalid={Boolean(errors.propietario_entidad)}
            aria-describedby={errors.propietario_entidad ? fieldId('propietario_entidad-error') : undefined} />
          {errors.propietario_entidad && <p id={fieldId('propietario_entidad-error')} className="mt-1 text-xs text-rose-600">{errors.propietario_entidad}</p>}
        </div>}
        </div>

        {/* Ubicación */}
        <div>
          <label htmlFor={fieldId('ubicacion')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Ubicación
          </label>
          <input id={fieldId('ubicacion')}
            ref={refs.ubicacion}
            type="text"
            value={values.ubicacion !== undefined && values.ubicacion !== null ? values.ubicacion : 'Resistencia, Chaco'}
            onChange={(e) => onChange('ubicacion', e.target.value)}
            className={getFieldClass('ubicacion')}
            aria-invalid={Boolean(errors.ubicacion)}
          />
        </div>

        <p className="col-span-full text-xs text-slate-500 dark:text-dm-400">Podés publicar el precio en USD, ARS o ambas monedas.</p>

        {/* Error unificado de precio */}
        {errors.precio && (
          <div className="col-span-full -mt-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in duration-150">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errors.precio}</span>
            </p>
          </div>
        )}

        {/* Descripción */}
        <div className="col-span-full">
          <label htmlFor={fieldId('descripcion')} className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Descripción
          </label>
          <div className="admin-description-resize col-span-full" data-testid="admin-description-resize">
            <textarea id={fieldId('descripcion')}
              ref={descriptionRef}
              value={values.descripcion || ''}
              onChange={(e) => onChange('descripcion', e.target.value)}
              className={`${getFieldClass('descripcion')} admin-description-textarea resize-none`}
              style={{ '--admin-description-height': `${descriptionHeight}px` }}
            />
            <button
              type="button"
              role="slider"
              tabIndex={0}
              className="admin-description-resize-handle"
              aria-label="Cambiar alto de la descripción"
              aria-orientation="vertical"
              aria-valuemin={96}
              aria-valuemax={maxDescriptionHeight}
              aria-valuenow={descriptionHeight}
              aria-controls={fieldId('descripcion')}
              title="Arrastrá para cambiar el alto"
              onPointerDown={startDescriptionResize}
              onPointerMove={moveDescriptionResize}
              onPointerUp={stopDescriptionResize}
              onPointerCancel={stopDescriptionResize}
              onLostPointerCapture={() => { resizeStartRef.current = null; }}
              onKeyDown={adjustDescriptionHeight}
            ><GripHorizontal aria-hidden="true" /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
