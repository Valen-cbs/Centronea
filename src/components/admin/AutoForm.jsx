import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import ImageManager from './ImageManager.jsx';
import { parseOptionalNumber } from '../../lib/priceUtils.js';

const initialValues = {
  marca: '',
  modelo: '',
  anio: '',
  kilometros: '',
  precio: '',
  precio_ars: '',
  descripcion: '',
  estado: 'Usado',
};

function normalizeExistingPhotos(photos = []) {
  return photos
    .map((photo) => (typeof photo === 'string' ? photo : photo?.url))
    .filter(Boolean)
    .map((url, index) => ({
      id: `photo-${index}-${url.slice(-12)}`,
      url,
    }));
}

export default function AutoForm({ currentAuto, onCancel, onSubmit, saving }) {
  const marcaInputRef = useRef(null);
  const modeloInputRef = useRef(null);
  const anioInputRef = useRef(null);
  const kmInputRef = useRef(null);
  const precioInputRef = useRef(null);

  const [values, setValues] = useState(initialValues);
  const [existingPhotos, setExistingPhotos] = useState([]);
  const [removedPhotos, setRemovedPhotos] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    setFieldErrors({});
    setServerError('');

    if (!currentAuto) {
      setValues(initialValues);
      setExistingPhotos([]);
      setRemovedPhotos([]);
      setNewFiles([]);
      return;
    }

    const isNewCar = (currentAuto.estado ?? 'Usado') === 'Nuevo';
    setValues({
      marca: currentAuto.marca ?? '',
      modelo: currentAuto.modelo ?? '',
      anio: currentAuto.anio ?? '',
      kilometros: currentAuto.kilometros ?? (isNewCar ? 0 : ''),
      precio: currentAuto.precio ?? '',
      precio_ars: currentAuto.precio_ars ?? '',
      descripcion: currentAuto.descripcion ?? '',
      estado: currentAuto.estado ?? 'Usado',
    });
    setExistingPhotos(normalizeExistingPhotos(currentAuto.fotos));
    setRemovedPhotos([]);
    setNewFiles([]);
  }, [currentAuto]);

  useEffect(
    () => () => {
      newFiles.forEach((file) => URL.revokeObjectURL(file.preview));
    },
    [newFiles],
  );

  const title = useMemo(
    () => (currentAuto ? 'Editar vehículo' : 'Publicar nuevo vehículo'),
    [currentAuto],
  );

  const handleFieldChange = (field, nextValue) => {
    setValues((previous) => {
      const next = { ...previous, [field]: nextValue };
      // Si el usuario cambia el estado a "Nuevo" y el kilometraje estaba vacío, sugerir 0 km
      if (
        field === 'estado' &&
        nextValue === 'Nuevo' &&
        (previous.kilometros === '' || previous.kilometros === null || previous.kilometros === undefined)
      ) {
        next.kilometros = 0;
      }
      return next;
    });

    // Si el campo tenía un error, limpiarlo inmediatamente mientras el usuario escribe
    if (fieldErrors[field] || (fieldErrors.precio && (field === 'precio' || field === 'precio_ars'))) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        if (field === 'precio' || field === 'precio_ars') {
          delete next.precio;
        }
        return next;
      });
    }
  };

  const handleFilesSelected = (files) => {
    const preparedFiles = files.map((file) =>
      Object.assign(file, {
        preview: URL.createObjectURL(file),
      }),
    );

    setNewFiles((previous) => [...previous, ...preparedFiles]);

    // Limpiar error de fotos si ya seleccionó archivos
    if (fieldErrors.fotos) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.fotos;
        return next;
      });
    }
  };

  const handleRemoveNewFile = (preview) => {
    setNewFiles((previous) => {
      const targetFile = previous.find((file) => file.preview === preview);
      if (targetFile) {
        URL.revokeObjectURL(targetFile.preview);
      }
      return previous.filter((file) => file.preview !== preview);
    });
  };

  const handleRemoveExistingPhoto = (photoToRemove) => {
    setExistingPhotos((previous) => previous.filter((photo) => photo.id !== photoToRemove.id));

    if (photoToRemove.databaseId || photoToRemove.url) {
      setRemovedPhotos((previous) => [...previous, photoToRemove]);
    }
  };

  const handleReorderExistingPhotos = (reorderedPhotos) => {
    setExistingPhotos(reorderedPhotos);
  };

  const resetForm = () => {
    setValues(initialValues);
    setExistingPhotos([]);
    setRemovedPhotos([]);
    setNewFiles([]);
    setFieldErrors({});
    setServerError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFieldErrors({});
    setServerError('');

    const trimmedMarca = values.marca.trim();
    const trimmedModelo = values.modelo.trim();
    const rawAnio = String(values.anio ?? '').trim();
    const parsedAnio = Number.parseInt(rawAnio, 10);
    const parsedKm = parseOptionalNumber(values.kilometros);
    const finalKm = (values.estado === 'Nuevo' && parsedKm === null) ? 0 : parsedKm;
    const parsedPrecio = parseOptionalNumber(values.precio);
    const parsedPrecioArs = parseOptionalNumber(values.precio_ars);

    const errors = {};

    // 1. Validación de Marca
    if (!trimmedMarca) {
      errors.marca = 'Ingresa la marca del vehículo (ej: Toyota, Ford, Volkswagen).';
    }

    // 2. Validación de Modelo
    if (!trimmedModelo) {
      errors.modelo = 'Ingresa el modelo del vehículo (ej: Hilux SRX, Focus Titanium).';
    }

    // 3. Validación de Año (Regla de Shneiderman: prevención y mensaje descriptivo)
    if (!rawAnio) {
      errors.anio = 'El año de fabricación es obligatorio (ej: 2022).';
    } else if (Number.isNaN(parsedAnio) || parsedAnio < 1900 || parsedAnio > 2099 || rawAnio.length !== 4) {
      errors.anio = `El año "${rawAnio}" no es válido. Debe ser un año de 4 dígitos entre 1900 y 2099 (ej: 2021).`;
    }

    // 4. Validación de Kilómetros
    if (finalKm !== null && finalKm < 0) {
      errors.kilometros = 'El kilometraje no puede ser un número negativo.';
    }

    // 5. Validación de Precios (al menos uno)
    if (parsedPrecio === null && parsedPrecioArs === null) {
      errors.precio = 'Debes ingresar al menos un precio de venta: en Dólares (USD) o en Pesos (ARS).';
    }

    // 6. Validación de Fotos (obligatorias)
    const totalPhotosCount = existingPhotos.length + newFiles.length;
    if (totalPhotosCount === 0) {
      errors.fotos = 'No se puede publicar un auto sin fotos. Debes adjuntar al menos una foto real del vehículo.';
    }

    // Si hay errores de validación, mostrarlos inline y enfocar el primer campo afectado
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (errors.marca) marcaInputRef.current?.focus();
      else if (errors.modelo) modeloInputRef.current?.focus();
      else if (errors.anio) anioInputRef.current?.focus();
      else if (errors.kilometros) kmInputRef.current?.focus();
      else if (errors.precio) precioInputRef.current?.focus();
      return;
    }

    try {
      await onSubmit({
        id: currentAuto?.id,
        values: {
          ...values,
          marca: trimmedMarca,
          modelo: trimmedModelo,
          anio: parsedAnio,
          kilometros: finalKm,
          precio: parsedPrecio,
          precio_ars: parsedPrecioArs,
        },
        existingPhotos,
        removedPhotos,
        newFiles,
      });

      if (!currentAuto) {
        resetForm();
      }
    } catch (error) {
      setServerError(error.message || 'Ocurrió un error inesperado al guardar el vehículo.');
    }
  };

  const getFieldClass = (fieldName) =>
    `field-base ${
      fieldErrors[fieldName]
        ? 'border-rose-400 dark:border-rose-500 bg-rose-50/30 dark:bg-rose-500/10 focus:border-rose-500 focus:ring-rose-500/20'
        : ''
    }`;

  return (
    <section className="glass-panel p-4 sm:p-6 lg:p-7">
      <div className="mb-4 sm:mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg sm:text-xl lg:text-2xl font-bold text-slate-900 dark:text-white">{title}</h2>
        </div>

        {currentAuto && (
          <button type="button" onClick={onCancel} className="btn-secondary">
            Cancelar edición
          </button>
        )}
      </div>

      <form noValidate onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          {/* Marca */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">
              Marca <span className="text-rose-500">*</span>
            </label>
            <input
              ref={marcaInputRef}
              type="text"
              value={values.marca}
              onChange={(event) => handleFieldChange('marca', event.target.value)}
              className={getFieldClass('marca')}
            />
            {fieldErrors.marca && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in duration-150">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{fieldErrors.marca}</span>
              </p>
            )}
          </div>

          {/* Modelo */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">
              Modelo <span className="text-rose-500">*</span>
            </label>
            <input
              ref={modeloInputRef}
              type="text"
              value={values.modelo}
              onChange={(event) => handleFieldChange('modelo', event.target.value)}
              className={getFieldClass('modelo')}
            />
            {fieldErrors.modelo && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in duration-150">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{fieldErrors.modelo}</span>
              </p>
            )}
          </div>

          {/* Año */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">
              Año <span className="text-rose-500">*</span>
            </label>
            <input
              ref={anioInputRef}
              type="number"
              value={values.anio}
              onChange={(event) => handleFieldChange('anio', event.target.value)}
              className={getFieldClass('anio')}
            />
            {fieldErrors.anio && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in duration-150">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{fieldErrors.anio}</span>
              </p>
            )}
          </div>

          {/* Kilómetros */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">
              Kilómetros <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional</span>
            </label>
            <input
              ref={kmInputRef}
              type="number"
              value={values.kilometros}
              onChange={(event) => handleFieldChange('kilometros', event.target.value)}
              className={getFieldClass('kilometros')}
            />
            {fieldErrors.kilometros && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in duration-150">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{fieldErrors.kilometros}</span>
              </p>
            )}
          </div>

          {/* Precio USD */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">
              Precio (USD) <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional si cargas ARS</span>
            </label>
            <input
              ref={precioInputRef}
              type="number"
              value={values.precio}
              onChange={(event) => handleFieldChange('precio', event.target.value)}
              className={getFieldClass('precio')}
            />
          </div>

          {/* Precio ARS */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">
              Precio (ARS) <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional si cargas USD</span>
            </label>
            <input
              type="number"
              value={values.precio_ars}
              onChange={(event) => handleFieldChange('precio_ars', event.target.value)}
              className={getFieldClass('precio')}
            />
          </div>

          {/* Mensaje de error unificado para precios */}
          {fieldErrors.precio && (
            <div className="col-span-full -mt-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in duration-150">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{fieldErrors.precio}</span>
              </p>
            </div>
          )}
        </div>

        {/* Descripción y Estado */}
        <div className="grid gap-3 sm:gap-4 xl:grid-cols-[1fr_220px]">
          <div>
            <label className="mb-1.5 sm:mb-2 block text-xs sm:text-sm font-semibold text-slate-800 dark:text-dm-200">Descripción</label>
            <textarea
              rows="3"
              value={values.descripcion}
              onChange={(event) => handleFieldChange('descripcion', event.target.value)}
              className="field-base min-h-24 sm:min-h-32 resize-y"
            />
          </div>

          <div>
            <label className="mb-1.5 sm:mb-2 block text-xs sm:text-sm font-semibold text-slate-800 dark:text-dm-200">
              Estado <span className="text-rose-500">*</span>
            </label>
            <select
              value={values.estado}
              onChange={(event) => handleFieldChange('estado', event.target.value)}
              className="field-base"
            >
              <option value="Nuevo">Nuevo</option>
              <option value="Usado">Usado</option>
              <option value="Reservado">Reservado</option>
            </select>
          </div>
        </div>

        {/* Administrador de Fotos */}
        <div className="space-y-2">
          <label className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-dm-200">
            Fotos del vehículo <span className="text-rose-500">*</span>
          </label>
          <ImageManager
            newFiles={newFiles}
            onFilesSelected={handleFilesSelected}
            onRemoveNewFile={handleRemoveNewFile}
            existingPhotos={existingPhotos}
            onRemoveExistingPhoto={handleRemoveExistingPhoto}
            onReorderExistingPhotos={handleReorderExistingPhotos}
          />
          {fieldErrors.fotos && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-500/10 p-3 sm:p-4 text-xs sm:text-sm font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2.5 animate-in fade-in duration-150">
              <AlertCircle className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-rose-500" />
              <span>{fieldErrors.fotos}</span>
            </div>
          )}
        </div>

        {/* Error general del servidor (si falla la red o BD) */}
        {serverError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10 p-3 sm:p-4 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row pt-1">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? 'Guardando...' : currentAuto ? 'Guardar cambios' : 'Publicar vehículo'}
          </button>
          <button
            type="button"
            onClick={() => {
              onCancel();
              resetForm();
            }}
            className="btn-secondary"
          >
            Limpiar formulario
          </button>
        </div>
      </form>
    </section>
  );
}
