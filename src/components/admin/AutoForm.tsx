import type { FormEvent } from 'react';
import type { AutoCatalogItem } from '../../types/domain.js';
import type { VehicleCreationAttempt, VehicleSaveProgress } from '../../services/carService.js';
import type { VehicleFormSubmission } from '../../services/adminVehicleWork.js';
import type { CarFormValues } from '../../lib/carFormState.js';
import type { UploadPhotoFile } from '../../types/vehiclePhotos.js';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import ImageManager from './ImageManager.jsx';
import CarFieldsGrid from './CarFieldsGrid.jsx';
import AdminVoiceAssistant from './AdminVoiceAssistant.jsx';
import { validateCarForm } from '../../lib/carForm.js';
import { createCarFormValues, changeCarField, clearCarFieldError } from '../../lib/carFormState.js';
import { useCarPhotosState } from '../../hooks/useCarPhotosState.js';
import { normalizeCarPhotos } from '../../lib/carNormalizer.js';
import './admin-tools.css';

const FormImageManager = memo(ImageManager);

export default function AutoForm({
  currentAuto,
  onCancel = null,
  onSubmit,
  saving,
  hideHeaderTitle = false,
  hideTopCancel = false,
  formId = 'car-form',
  onDirtyChange,
  retainedDraft,
  previousError,
  onResetDraft,
}: {
  currentAuto?: AutoCatalogItem | null; onCancel?: (() => void) | null;
  onSubmit: (input: VehicleFormSubmission) => void | Promise<unknown>;
  saving?: boolean; hideHeaderTitle?: boolean; hideTopCancel?: boolean; formId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  retainedDraft?: VehicleFormSubmission;
  previousError?: string;
  onResetDraft?: () => void;
}) {
  const formTopRef = useRef<HTMLElement>(null);
  const marcaInputRef = useRef<HTMLInputElement>(null);
  const modeloInputRef = useRef<HTMLInputElement>(null);
  const anioInputRef = useRef<HTMLInputElement>(null);
  const kmInputRef = useRef<HTMLInputElement>(null);
  const precioInputRef = useRef<HTMLInputElement>(null);

  const currentAutoId = currentAuto?.id != null ? String(currentAuto.id) : null;
  const prevAutoIdRef = useRef(currentAutoId);
  const [initialDraft] = useState(retainedDraft);
  const [sourceAuto, setSourceAuto] = useState(currentAuto);
  const draftRevision = useRef(initialDraft ? initialDraft.expectedRevision : currentAuto?.revision);
  const creation = useRef<VehicleCreationAttempt>(initialDraft?.creation ?? {});

  const [values, setValues] = useState(() => initialDraft?.values ?? createCarFormValues(currentAuto));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState(previousError ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<VehicleSaveProgress | null>(null);
  const submissionRef = useRef(false);
  const isBusy = Boolean(saving || submitting);
  const guardEdit = useCallback(<Args extends unknown[]>(action: (...args: Args) => void) => (...args: Args) => {
    if (!saving && !submissionRef.current) action(...args);
  }, [saving]);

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
    restoreSubmittedPhotos,
    handleEditPhoto,
    handleRestorePhoto,
  } = useCarPhotosState(currentAuto?.fotos, currentAuto?.fotos_historial);
  const photoActions = useMemo(() => ({
    onRemoveNewFile: guardEdit(handleRemoveNewFile),
    onReorderNewFiles: guardEdit(handleReorderNewFiles),
    onRemoveExistingPhoto: guardEdit(handleRemoveExistingPhoto),
    onReorderExistingPhotos: guardEdit(handleReorderExistingPhotos),
    onEditPhoto: guardEdit(handleEditPhoto),
    onRestorePhoto: guardEdit(handleRestorePhoto),
  }), [guardEdit, handleRemoveNewFile, handleReorderNewFiles, handleRemoveExistingPhoto, handleReorderExistingPhotos, handleEditPhoto, handleRestorePhoto]);

  const initialValues = useMemo(() => createCarFormValues(sourceAuto), [sourceAuto]);
  const fieldsChanged = (Object.keys(values) as (keyof CarFormValues)[]).some(key => String(values[key] ?? '') !== String(initialValues[key] ?? ''));
  const photosChanged = normalizeCarPhotos(existingPhotos).join('\n') !== normalizeCarPhotos(sourceAuto?.fotos).join('\n');
  const dirty = fieldsChanged || photosChanged || newFiles.length > 0 || removedPhotos.length > 0;

  useLayoutEffect(() => {
    if (initialDraft) restoreSubmittedPhotos(initialDraft.existingPhotos, initialDraft.newFiles, initialDraft.removedPhotos);
  }, [initialDraft, restoreSubmittedPhotos]);

  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);

  useEffect(() => {
    // Un editor intacto puede adoptar la revisión más nueva. Una ficha editada
    // conserva su base para que el servidor detecte conflictos.
    const sameVehicle = prevAutoIdRef.current === currentAutoId;
    if (sameVehicle && (initialDraft || dirty || submitting || currentAuto?.revision === draftRevision.current)) return;
    prevAutoIdRef.current = currentAutoId;
    draftRevision.current = currentAuto?.revision;
    creation.current = {};

    setSourceAuto(currentAuto);
    setFieldErrors({});
    setServerError('');
    setValues(createCarFormValues(currentAuto));
    resetPhotos(currentAuto?.fotos, currentAuto?.fotos_historial);
  }, [currentAutoId, currentAuto, resetPhotos, dirty, initialDraft, submitting]);

  const title = useMemo(
    () => (currentAuto ? 'Editar vehículo' : 'Publicar nuevo vehículo'),
    [currentAuto],
  );

  const handleFieldChange = (field: keyof CarFormValues, nextValue: string) => {
    if (saving || submissionRef.current) return;
    setValues((previous) => changeCarField(previous, field, nextValue));
    if (fieldErrors[field] || (fieldErrors.precio && (field === 'precio' || field === 'precio_ars'))) {
      setFieldErrors((previous) => clearCarFieldError(previous, field));
    }
  };

  const onFilesSelected = useCallback((files: ArrayLike<UploadPhotoFile>) => {
    if (saving || submissionRef.current) return;
    handleFilesSelected(files);
    if (fieldErrors.fotos) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.fotos;
        return next;
      });
    }
  }, [saving, handleFilesSelected, fieldErrors.fotos]);

  const resetForm = () => {
    onResetDraft?.();
    creation.current = {};
    setValues(createCarFormValues());
    resetPhotos([]);
    setFieldErrors({});
    setServerError('');
  };

  const handleCancel = () => {
    if (saving || submissionRef.current) return;
    onCancel?.();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || submissionRef.current) return;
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

    submissionRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit({
        id: currentAuto?.id,
        expectedRevision: draftRevision.current,
        creation: currentAuto ? undefined : creation.current,
        values,
        existingPhotos,
        removedPhotos,
        newFiles,
        onProgress: setProgress,
      });

      if (!currentAuto) {
        resetForm();
      }
    } catch (error) {
      setServerError((error instanceof Error && error.message) || 'Ocurrió un error inesperado al guardar el vehículo.');
    } finally {
      submissionRef.current = false;
      setSubmitting(false);
      setProgress(null);
    }
  };

  const handleApplyAiDraft = (changes: Partial<CarFormValues>) => {
    if (saving || submissionRef.current) return;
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
        {submitting && <p role="status" className="text-sm font-medium text-slate-700 dark:text-dm-200">
          {progress?.phase === 'preparing-photos'
            ? `Optimizando fotos (${progress.completed}/${progress.total})`
            : progress?.phase === 'uploading-photos'
              ? `Subiendo fotos (${progress.completed}/${progress.total})`
              : 'Guardando vehículo…'}
        </p>}
        <fieldset disabled={isBusy} className="min-w-0 space-y-4 sm:space-y-5" aria-label="Ficha del vehículo">
        <div className="admin-form-section-heading">
          <h3 className="admin-form-section-label">Ficha del vehículo</h3>
          <div className="admin-form-assistant-actions flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto min-w-0">
            <AdminVoiceAssistant
              disabled={isBusy}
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
          <FormImageManager
            newFiles={newFiles}
            onFilesSelected={onFilesSelected}
            {...photoActions}
            existingPhotos={existingPhotos}
            disabled={isBusy}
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
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10 p-3 sm:p-4 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <div className="admin-form-footer">
          <button type="submit" disabled={isBusy} className="btn-primary">
            {isBusy ? 'Guardando...' : currentAuto ? 'Guardar cambios' : 'Publicar vehículo'}
          </button>
          <button
            type="button"
            onClick={guardEdit(currentAuto ? handleCancel : resetForm)}
            className="btn-secondary"
          >
            {currentAuto ? 'Cancelar edición' : 'Limpiar formulario'}
          </button>
        </div>
        </fieldset>
      </form>
    </section>
  );
}
