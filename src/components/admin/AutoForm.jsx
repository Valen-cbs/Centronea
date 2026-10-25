import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import ImageManager from './ImageManager.jsx';
import CarFieldsGrid from './CarFieldsGrid.jsx';
import AdminVoiceAssistant from './AdminVoiceAssistant.jsx';
import { validateCarForm } from '../../lib/carForm.js';
import { createCarFormValues, changeCarField, clearCarFieldError } from '../../lib/carFormState.js';
import { useCarPhotosState } from '../../hooks/useCarPhotosState.js';
import { normalizeCarPhotos } from '../../lib/carNormalizer.js';
import './admin-tools.css';

export default function AutoForm({
  currentAuto,
  onCancel,
  onSubmit,
  saving,
  hideHeaderTitle = false,
  hideTopCancel = false,
  formId = 'car-form',
  onDirtyChange,
}) {
  const formTopRef = useRef(null);
  const marcaInputRef = useRef(null);
  const modeloInputRef = useRef(null);
  const anioInputRef = useRef(null);
  const kmInputRef = useRef(null);
  const precioInputRef = useRef(null);

  const currentAutoId = currentAuto?.id != null ? String(currentAuto.id) : null;
  const prevAutoIdRef = useRef(currentAutoId);

  const [values, setValues] = useState(() => createCarFormValues(currentAuto));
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
  } = useCarPhotosState(currentAuto?.fotos);

  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  useEffect(() => {
    if (!onDirtyChange) return;
    const initial = createCarFormValues(currentAuto);
    const fieldsChanged = Object.keys(values).some(key => String(values[key] ?? '') !== String(initial[key] ?? ''));
    const photosChanged = normalizeCarPhotos(existingPhotos).join('\n') !== normalizeCarPhotos(currentAuto?.fotos).join('\n');
    onDirtyChange(fieldsChanged || photosChanged || newFiles.length > 0 || removedPhotos.length > 0);
  }, [currentAuto, values, existingPhotos, newFiles, removedPhotos, onDirtyChange]);

  useEffect(() => {
    // Si el ID del vehículo no cambió, NO resetear el formulario bajo ninguna circunstancia.
    // Esto previene que re-renders del componente o la selección de fotos borren los datos.
    if (prevAutoIdRef.current === currentAutoId) {
      return;
    }
    prevAutoIdRef.current = currentAutoId;

    setFieldErrors({});
    setServerError('');
    setValues(createCarFormValues(currentAuto));
    resetPhotos(currentAuto?.fotos);
  }, [currentAutoId, currentAuto, resetPhotos]);

  const title = useMemo(
    () => (currentAuto ? 'Editar vehículo' : 'Publicar nuevo vehículo'),
    [currentAuto],
  );

  const handleFieldChange = (field, nextValue) => {
    setValues((previous) => changeCarField(previous, field, nextValue));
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
    setValues(createCarFormValues());
    resetPhotos([]);
    setFieldErrors({});
    setServerError('');
  };

  const handleCancel = () => {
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

      if (!currentAuto) {
        resetForm();
      }
    } catch (error) {
      setServerError(error.message || 'Ocurrió un error inesperado al guardar el vehículo.');
    }
  };

  const handleApplyAiDraft = (changes) => {
    setValues((prev) => ({ ...prev, ...changes }));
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
    <section ref={formTopRef} className="admin-auto-form">
      {!hideHeaderTitle && (
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
        </div>
      )}

      <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
        <div className="admin-form-section-heading">
          <h3 className="admin-form-section-label">Ficha del vehículo</h3>
          <div className="admin-form-assistant-actions flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto min-w-0">
            <AdminVoiceAssistant
              currentState={values}
              onApplyDraft={handleApplyAiDraft}
              label={currentAuto ? 'Editar con voz' : 'Cargar con voz'}
              className="admin-voice-controls w-full sm:w-auto"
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
        <div className="admin-auto-fields">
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
        </div>

        {/* Administrador de Fotos */}
        <div className="admin-auto-photos space-y-3 border-t border-slate-100 dark:border-dm-800 pt-4">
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

        <div className="admin-form-footer">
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
