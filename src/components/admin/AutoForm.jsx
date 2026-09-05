import { useEffect, useMemo, useRef, useState } from 'react';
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
  const [values, setValues] = useState(initialValues);
  const [existingPhotos, setExistingPhotos] = useState([]);
  const [removedPhotos, setRemovedPhotos] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setFormError('');

    if (!currentAuto) {
      setValues(initialValues);
      setExistingPhotos([]);
      setRemovedPhotos([]);
      setNewFiles([]);
      return;
    }

    setValues({
      marca: currentAuto.marca ?? '',
      modelo: currentAuto.modelo ?? '',
      anio: currentAuto.anio ?? '',
      kilometros: currentAuto.kilometros ?? '',
      precio: currentAuto.precio ?? '',
      precio_ars: currentAuto.precio_ars ?? '',
      descripcion: currentAuto.descripcion ?? '',
      estado: currentAuto.estado ?? 'Usado',
    });
    setExistingPhotos(normalizeExistingPhotos(currentAuto.fotos));
    setRemovedPhotos([]);
    setNewFiles([]);

    const timer = setTimeout(() => {
      marcaInputRef.current?.focus();
    }, 350);
    return () => clearTimeout(timer);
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
    setValues((previous) => ({ ...previous, [field]: nextValue }));
  };

  const handleFilesSelected = (files) => {
    const preparedFiles = files.map((file) =>
      Object.assign(file, {
        preview: URL.createObjectURL(file),
      }),
    );

    setNewFiles((previous) => [...previous, ...preparedFiles]);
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
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');

    const trimmedMarca = values.marca.trim();
    const trimmedModelo = values.modelo.trim();
    const parsedAnio = Number.parseInt(values.anio, 10);
    const parsedKm = parseOptionalNumber(values.kilometros);
    const parsedPrecio = parseOptionalNumber(values.precio);
    const parsedPrecioArs = parseOptionalNumber(values.precio_ars);

    if (!trimmedMarca) {
      setFormError('La marca es obligatoria.');
      return;
    }

    if (!trimmedModelo) {
      setFormError('El modelo es obligatorio.');
      return;
    }

    if (Number.isNaN(parsedAnio) || parsedAnio < 1900 || parsedAnio > 2099) {
      setFormError('Ingresa un año valido entre 1900 y 2099.');
      return;
    }

    if (parsedKm !== null && parsedKm < 0) {
      setFormError('El kilometraje no puede ser negativo.');
      return;
    }

    if (parsedPrecio === null && parsedPrecioArs === null) {
      setFormError('Debes ingresar al menos un precio: en USD o en ARS.');
      return;
    }

    const totalPhotosCount = existingPhotos.length + newFiles.length;
    if (totalPhotosCount === 0) {
      setFormError('No se puede publicar un vehículo sin fotos. Debes agregar al menos una imagen.');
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
          kilometros: parsedKm,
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
      setFormError(error.message || 'Ocurrio un error al guardar el vehiculo.');
    }
  };

  return (
    <section className="glass-panel p-6">
      <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h2>
        </div>

        {currentAuto && (
          <button type="button" onClick={onCancel} className="btn-secondary">
            Cancelar edición
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">Marca</label>
            <input
              ref={marcaInputRef}
              type="text"
              value={values.marca}
              onChange={(event) => handleFieldChange('marca', event.target.value)}
              className="field-base"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">Modelo</label>
            <input
              type="text"
              value={values.modelo}
              onChange={(event) => handleFieldChange('modelo', event.target.value)}
              className="field-base"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">Año</label>
            <input
              type="number"
              min="1900"
              max="2099"
              value={values.anio}
              onChange={(event) => handleFieldChange('anio', event.target.value)}
              className="field-base"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">
              Kilómetros <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional</span>
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={values.kilometros}
              onChange={(event) => handleFieldChange('kilometros', event.target.value)}
              className="field-base"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">
              Precio (USD) <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional si cargas ARS</span>
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={values.precio}
              onChange={(event) => handleFieldChange('precio', event.target.value)}
              className="field-base"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">
              Precio (ARS) <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional si cargas USD</span>
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={values.precio_ars}
              onChange={(event) => handleFieldChange('precio_ars', event.target.value)}
              className="field-base"
            />
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_220px]">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">Descripción</label>
            <textarea
              rows="5"
              value={values.descripcion}
              onChange={(event) => handleFieldChange('descripcion', event.target.value)}
              className="field-base min-h-36 resize-y"
              placeholder="Describe el estado, equipamiento y diferenciales del vehículo."
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800 dark:text-dm-200">Estado</label>
            <select
              value={values.estado}
              onChange={(event) => handleFieldChange('estado', event.target.value)}
              className="field-base"
            >
              <option value="Nuevo">Nuevo</option>
              <option value="Usado">Usado</option>
            </select>
          </div>
        </div>

        <ImageManager
          newFiles={newFiles}
          onFilesSelected={handleFilesSelected}
          onRemoveNewFile={handleRemoveNewFile}
          existingPhotos={existingPhotos}
          onRemoveExistingPhoto={handleRemoveExistingPhoto}
          onReorderExistingPhotos={handleReorderExistingPhotos}
        />

        {formError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-400">
            {formError}
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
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
