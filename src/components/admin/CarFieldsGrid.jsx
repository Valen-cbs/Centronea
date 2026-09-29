import React from 'react';
import { AlertCircle, ChevronDown } from 'lucide-react';

/**
 * CarFieldsGrid - Componente reutilizable para los campos del vehículo.
 * Cumple con SOLID (SRP): Solo se encarga de renderizar la cuadrícula de inputs,
 * sus estados de error inline y asociar las referencias para foco automático.
 */
export default function CarFieldsGrid({
  values,
  errors = {},
  onChange,
  refs = {},
}) {
  const getFieldClass = (field) => {
    const isPrice = field === 'precio' || field === 'precio_ars';
    const isSelect = field === 'estado' || field === 'tipo_vehiculo' || field === 'combustible' || field === 'transmision';
    const paddingX = isPrice
      ? 'pl-8 sm:pl-9 pr-3 sm:pr-3.5'
      : isSelect
      ? 'pl-3 sm:pl-3.5 pr-8 sm:pr-9'
      : 'px-3 sm:px-3.5';

    const base = `admin-input w-full rounded-xl border bg-white dark:bg-dm-950 ${paddingX} py-1.5 sm:py-2 text-slate-900 dark:text-white transition shadow-sm outline-none`;
    const isError = Boolean(errors[field]);
    if (isError) {
      return `${base} border-rose-500 focus:border-rose-600 focus:ring-2 focus:ring-rose-500/20 dark:border-rose-500 dark:focus:border-rose-400`;
    }
    return `${base} border-slate-200 dark:border-dm-700 focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20 dark:focus:border-accent-400`;
  };

  const handleNumberKeyDown = (e) => {
    // Bloquear caracteres de notación científica ('e', 'E') y signos ('+', '-')
    if (['e', 'E', '+', '-'].includes(e.key)) {
      e.preventDefault();
    }
  };

  const handleNumberPaste = (field) => (e) => {
    const text = e.clipboardData?.getData('text') || '';
    if (/[eE+-]/.test(text)) {
      e.preventDefault();
      const sanitized = text.replace(/[^0-9]/g, '');
      onChange(field, sanitized);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
        {/* Marca */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Marca <span className="text-rose-500">*</span>
          </label>
          <input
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
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Modelo y Versión <span className="text-rose-500">*</span>
          </label>
          <input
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

        {/* Color */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Color <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional</span>
          </label>
          <input
            ref={refs.color}
            type="text"
            value={values.color || ''}
            onChange={(e) => onChange('color', e.target.value)}
            className={getFieldClass('color')}
            aria-invalid={Boolean(errors.color)}
          />
        </div>

        {/* Combustible */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Combustible
          </label>
          <div className="relative">
            <select
              ref={refs.combustible}
              value={values.combustible || ''}
              onChange={(e) => onChange('combustible', e.target.value)}
              className={`${getFieldClass('combustible')} appearance-none pr-8 cursor-pointer font-medium`}
            >
              <option value="">Sin especificar</option>
              <option value="Nafta">Nafta</option>
              <option value="Diésel">Diésel</option>
              <option value="Híbrido">Híbrido</option>
              <option value="Eléctrico">Eléctrico</option>
              <option value="GNC">GNC</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-dm-400 transition-colors z-10 shrink-0" />
          </div>
        </div>

        {/* Transmisión */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Transmisión
          </label>
          <div className="relative">
            <select
              ref={refs.transmision}
              value={values.transmision || ''}
              onChange={(e) => onChange('transmision', e.target.value)}
              className={`${getFieldClass('transmision')} appearance-none pr-8 cursor-pointer font-medium`}
            >
              <option value="">Sin especificar</option>
              <option value="Manual">Manual</option>
              <option value="Automática">Automática</option>
              <option value="Automática (CVT)">Automática (CVT)</option>
              <option value="Automática (Secuencial)">Automática (Secuencial)</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-dm-400 transition-colors z-10 shrink-0" />
          </div>
        </div>

        {/* Ubicación */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Ubicación
          </label>
          <input
            ref={refs.ubicacion}
            type="text"
            value={values.ubicacion !== undefined && values.ubicacion !== null ? values.ubicacion : 'Resistencia, Chaco'}
            onChange={(e) => onChange('ubicacion', e.target.value)}
            className={getFieldClass('ubicacion')}
            aria-invalid={Boolean(errors.ubicacion)}
          />
        </div>

        {/* Año */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Año <span className="text-rose-500">*</span>
          </label>
          <input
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

        {/* Kilómetros */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Kilómetros <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional</span>
          </label>
          <input
            ref={refs.kilometros}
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

        {/* Precio USD */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Precio (USD) <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional si cargas ARS</span>
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs sm:text-sm font-semibold select-none">$</span>
            <input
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

        {/* Precio ARS */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Precio (ARS) <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional si cargas USD</span>
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs sm:text-sm font-semibold select-none">$</span>
            <input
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

        {/* Error unificado de precio */}
        {errors.precio && (
          <div className="col-span-full -mt-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in duration-150">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errors.precio}</span>
            </p>
          </div>
        )}

        {/* Tipo de vehículo: clasificación para los filtros de la landing */}
        <div>
          <label htmlFor="tipo-vehiculo" className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Tipo de vehículo <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <select
              id="tipo-vehiculo"
              ref={refs.tipo_vehiculo}
              value={values.tipo_vehiculo || 'auto'}
              onChange={(e) => onChange('tipo_vehiculo', e.target.value)}
              className={`${getFieldClass('tipo_vehiculo')} appearance-none pr-8 cursor-pointer font-medium`}
              aria-invalid={Boolean(errors.tipo_vehiculo)}
            >
              <option value="auto">Auto</option>
              <option value="moto">Moto</option>
              <option value="camioneta">Camioneta</option>
              <option value="utilitario">Utilitario</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-dm-400 transition-colors z-10 shrink-0" />
          </div>
          {errors.tipo_vehiculo && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.tipo_vehiculo}</p>}
        </div>

        {/* Estado */}
        <div className="sm:col-span-2 md:col-span-1 xl:col-span-1">
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Estado <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <select
              value={values.estado || 'Usado'}
              onChange={(e) => onChange('estado', e.target.value)}
              className={`${getFieldClass('estado')} appearance-none pr-8 cursor-pointer font-medium`}
            >
              <option value="Usado">Usado</option>
              <option value="Nuevo">Nuevo (0km)</option>
              <option value="Reservado">Reservado</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-dm-400 transition-colors z-10 shrink-0" />
          </div>
        </div>

        {/* Descripción */}
        <div className="sm:col-span-2 md:col-span-2 xl:col-span-3">
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-1 sm:mb-1.5">
            Descripción
          </label>
          <textarea
            rows={3}
            value={values.descripcion || ''}
            onChange={(e) => onChange('descripcion', e.target.value)}
            className={`${getFieldClass('descripcion')} resize-y`}
          />
        </div>
      </div>
    </div>
  );
}
