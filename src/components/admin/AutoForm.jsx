import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import ImageManager from './ImageManager.jsx';
import CarFieldsGrid from './CarFieldsGrid.jsx';
import AdminVoiceAssistant from './AdminVoiceAssistant.jsx';
import { validateCarForm } from '../../lib/carForm.js';
import { createCarFormValues, changeCarField, clearCarFieldError } from '../../lib/carFormState.js';
import { saveCarFormDraft, loadCarFormDraft, clearCarFormDraft } from '../../lib/carFormDraft.js';
import { useCarPhotosState } from '../../hooks/useCarPhotosState.js';

export default function AutoForm({
  currentAuto,
  onCancel,
  onSubmit,
  saving,
  hideHeaderTitle = false,
  hideTopCancel = false,
  formId = 'car-form',
}) {
  const formTopRef = useRef(null);
  const marcaInputRef = useRef(null);
  const modeloInputRef = useRef(null);
  const anioInputRef = useRef(null);
  const kmInputRef = useRef(null);
  const precioInputRef = useRef(null);

  const currentAutoId = currentAuto?.id;

  const [values, setValues] = useState(() => {
    const draft = loadCarFormDraft(currentAutoId);
    if (draft && typeof draft === 'object' && Object.keys(draft).length > 0) {
      return { ...createCarFormValues(currentAuto), ...draft };
    }
    return createCarFormValues(currentAuto);
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');

  const {
    existingPhotos,
    removedPhotos,
    newFiles,
    totalPhotosCount,
    handleFilesSelected,
    handleRemoveNewFile,
    handleRemoveExistingPhoto,
    handleReorderExistingPhotos,
    handleReorderNewFiles,
    resetPhotos,
  } = useCarPhotosState(currentAuto?.fotos, currentAutoId);

  const isInitialMount = useRef(true);
  const prevAutoIdRef = useRef(currentAutoId);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    // Solo reaccionar si el ID del vehículo realmente cambió (ej: navegación entre diferentes autos)
    if (prevAutoIdRef.current === currentAutoId) {
      return;
    }
    prevAutoIdRef.current = currentAutoId;

    setFieldErrors({});
    setServerError('');

    if (!currentAuto) {
      const draft = loadCarFormDraft(null);
      if (draft && typeof draft === 'object' && Object.keys(draft).length > 0) {
        setValues({ ...createCarFormValues(), ...draft });
      } else {
        setValues(createCarFormValues());
      }
      resetPhotos([]);
      return;
    }

    const draft = loadCarFormDraft(currentAuto.id);
    if (draft && typeof draft === 'object' && Object.keys(draft).length > 0) {
      setValues({ ...createCarFormValues(currentAuto), ...draft });
    } else {
      setValues(createCarFormValues(currentAuto));
    }
    resetPhotos(currentAuto.fotos);
  }, [currentAutoId, resetPhotos, currentAuto]);

  const title = useMemo(
    () => (currentAuto ? 'Editar vehículo' : 'Publicar nuevo vehículo'),
    [currentAuto],
  );

  const handleFieldChange = (field, nextValue) => {
    setValues((previous) => {
      const next = changeCarField(previous, field, nextValue);
      saveCarFormDraft(currentAutoId, next);
      return next;
    });
    if (fieldErrors[field] || (fieldErrors.precio && (field === 'precio' || field === 'precio_ars'))) {
      setFieldErrors((previous) => clearCarFieldError(previous, field));
    }
  };

  const onFilesSelected = (files) => {
    handleFilesSelected(files);
    if (fieldErrors.fotos) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.fotos;
        return next;
      });
    }
  };

  const resetForm = () => {
    clearCarFormDraft(currentAutoId);
    setValues(createCarFormValues());
    resetPhotos([]);
    setFieldErrors({});
    setServerError('');
  };

  const handleCancel = () => {
    clearCarFormDraft(currentAutoId);
    onCancel?.();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFieldErrors({});
    setServerError('');

    const { isValid, errors } = validateCarForm(values, totalPhotosCount);

    // Si hay errores de validación, mostrarlos inline y enfocar el primer campo afectado
    if (!isValid) {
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
        values,
        existingPhotos,
        removedPhotos,
        newFiles,
      });

      clearCarFormDraft(currentAutoId);

      if (!currentAuto) {
        resetForm();
      }
    } catch (error) {
      setServerError(error.message || 'Ocurrió un error inesperado al guardar el vehículo.');
    }
  };

  const handleApplyAiDraft = (changes) => {
    setValues((prev) => {
      const next = { ...prev, ...changes };
      saveCarFormDraft(currentAutoId, next);
      return next;
    });
    setFieldErrors((prev) => {
      const next = { ...prev };
      Object.keys(changes).forEach((key) => {
        delete next[key];
      });
      if (changes.precio || changes.precio_ars) {
        delete next.precio;
      }
      return next;
    });
  };

  return (
    <section ref={formTopRef} className="glass-panel p-3.5 sm:p-6 lg:p-7">
      <div className={`mb-4 sm:mb-6 flex flex-col gap-3 sm:flex-row sm:items-center ${hideHeaderTitle ? 'sm:justify-end' : 'sm:justify-between'}`}>
        {!hideHeaderTitle && (
          <div>
            <h2 className="text-lg sm:text-xl lg:text-2xl font-bold text-slate-900 dark:text-white">{title}</h2>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto min-w-0">
          <AdminVoiceAssistant
            currentState={values}
            onApplyDraft={handleApplyAiDraft}
            label={currentAuto ? 'Editar con voz' : 'Cargar con voz'}
            className="w-full sm:w-auto"
          />

          {currentAuto && !hideTopCancel && (
            <button
              type="button"
              onClick={handleCancel}
              className="btn-secondary w-full sm:w-auto shrink-0"
            >
              Cancelar edición
            </button>
          )}
        </div>
      </div>

      <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-3.5 sm:space-y-6">
        <CarFieldsGrid
          values={values}
          errors={fieldErrors}
          onChange={handleFieldChange}
          refs={{
            marca: marcaInputRef,
            modelo: modeloInputRef,
            anio: anioInputRef,
            kilometros: kmInputRef,
            precio: precioInputRef,
          }}
        />

        {/* Administrador de Fotos */}
        <div className="space-y-2">
          <label className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-dm-200">
            Fotos del vehículo <span className="text-rose-500">*</span>
          </label>
          <ImageManager
            newFiles={newFiles}
            onFilesSelected={onFilesSelected}
            onRemoveNewFile={handleRemoveNewFile}
            onReorderNewFiles={handleReorderNewFiles}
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

        <div className="flex flex-col gap-2 sm:flex-row pt-1">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? 'Guardando...' : currentAuto ? 'Guardar cambios' : 'Publicar vehículo'}
          </button>
          <button
            type="button"
            onClick={currentAuto ? handleCancel : resetForm}
            className="btn-secondary"
          >
            {currentAuto ? 'Cancelar edición' : 'Limpiar formulario'}
          </button>
        </div>
      </form>
    </section>
  );
}
