import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Mic, ChevronDown } from 'lucide-react';
import ImageManager from './ImageManager.jsx';
import CarFieldsGrid from './CarFieldsGrid.jsx';
import AdminVoiceAssistant from './AdminVoiceAssistant.jsx';
import { validateCarForm } from '../../lib/carForm.js';
import { createCarFormValues, changeCarField, clearCarFieldError } from '../../lib/carFormState.js';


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
  const formTopRef = useRef(null);
  const marcaInputRef = useRef(null);
  const modeloInputRef = useRef(null);
  const anioInputRef = useRef(null);
  const kmInputRef = useRef(null);
  const precioInputRef = useRef(null);

  const [values, setValues] = useState(createCarFormValues);
  const [existingPhotos, setExistingPhotos] = useState([]);
  const [removedPhotos, setRemovedPhotos] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);

  useEffect(() => {
    setFieldErrors({});
    setServerError('');

    if (!currentAuto) {
      setValues(createCarFormValues());
      setExistingPhotos([]);
      setRemovedPhotos([]);
      setNewFiles([]);
      return;
    }

    setValues(createCarFormValues(currentAuto));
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
    setValues((previous) => changeCarField(previous, field, nextValue));
    if (fieldErrors[field] || (fieldErrors.precio && (field === 'precio' || field === 'precio_ars'))) {
      setFieldErrors((previous) => clearCarFieldError(previous, field));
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
    setValues(createCarFormValues());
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

    const { isValid, errors } = validateCarForm(values, existingPhotos.length + newFiles.length);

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

    // Desplazar suavemente al inicio del formulario para ver inmediatamente los datos cargados sin notificación
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section ref={formTopRef} className="glass-panel p-4 sm:p-6 lg:p-7">
      <div className="mb-4 sm:mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg sm:text-xl lg:text-2xl font-bold text-slate-900 dark:text-white">{title}</h2>
        </div>

        <div className="relative flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsVoiceOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 sm:gap-2 rounded-xl border px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              isVoiceOpen
                ? 'border-accent-500 bg-accent-50 text-accent-700 dark:border-accent-500/50 dark:bg-accent-500/10 dark:text-accent-300 shadow-xs'
                : 'border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 text-slate-700 dark:text-dm-200 hover:border-slate-300 dark:hover:border-dm-600 hover:bg-slate-50 dark:hover:bg-dm-800'
            }`}
            title="Cargar o modificar datos por voz con IA"
          >
            <Mic className="w-4 h-4 text-accent-500" />
            <span>Cargar con voz</span>
            <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${isVoiceOpen ? 'rotate-180' : ''}`} />
          </button>

          {currentAuto && (
            <button type="button" onClick={onCancel} className="btn-secondary">
              Cancelar edición
            </button>
          )}

          {/* Asistente de voz desplegable flotante */}
          <AdminVoiceAssistant
            currentState={values}
            onApplyDraft={handleApplyAiDraft}
            isOpen={isVoiceOpen}
            onClose={() => setIsVoiceOpen(false)}
          />
        </div>
      </div>

      <form noValidate onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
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
