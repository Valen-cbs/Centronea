import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, Trash2, Loader2, Bot, Image as ImageIcon, AlertCircle } from 'lucide-react';
import ChatInputForm from '../chat/ChatInputForm.jsx';
import ChatVoiceIndicator from '../chat/ChatVoiceIndicator.jsx';
import CarFieldsGrid from './CarFieldsGrid.jsx';
import ImageManager from './ImageManager.jsx';
import { useVoiceInput } from '../../hooks/useVoiceInput.js';
import { requestCarDraft } from '../../services/carDraftService.js';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import { validateCarForm } from '../../lib/carForm.js';
import { createCarFormValues, changeCarField, clearCarFieldError } from '../../lib/carFormState.js';

const EMPTY_PHOTOS = [];
const noop = () => {};

/**
 * AdminAICreator - Carga de vehículos asistida por CentroAI y edición manual integrada.
 * Formato unificado con AutoForm (campos arriba, fotos abajo, botones estándar).
 */
export default function AdminAICreator({ onCancel, onSubmit, saving }) {
  const { usdToArsRate } = useConfig();
  const [newFiles, setNewFiles] = useState([]);
  const [carData, setCarData] = useState(createCarFormValues);
  const [assistantMessage, setAssistantMessage] = useState(
    'Hola Miguel, dictame o escribí los datos del vehículo para armar la ficha.'
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [isVoiceErrorDismissed, setIsVoiceErrorDismissed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const inputRef = useRef(null);
  const marcaInputRef = useRef(null);
  const modeloInputRef = useRef(null);
  const anioInputRef = useRef(null);
  const kmInputRef = useRef(null);
  const precioInputRef = useRef(null);

  const {
    isListening,
    isProcessing: isVoiceProcessing,
    isSupported: isVoiceSupported,
    errorMessage: voiceError,
    setErrorMessage: setVoiceError,
    startListening,
    stopListening,
  } = useVoiceInput({
    onTranscript: (spokenText, autoSend = false) => {
      const clean = (spokenText || '').trim();
      if (!clean) return;
      setTextInput(clean);
      if (autoSend) {
        processInstruction(clean);
      }
    },
    onStop: () => {
      inputRef.current?.focus();
    },
  });

  const chatMessagesRef = useRef(null);
  const fichaRef = useRef(null);

  // Auto-scroll contenido SOLO dentro de la caja de chat
  useEffect(() => {
    if (chatMessagesRef.current) {
      chatMessagesRef.current.scrollTo({
        top: chatMessagesRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [assistantMessage]);

  const handleFilesSelected = (files) => {
    const preparedFiles = files.map((file) =>
      Object.assign(file, {
        preview: URL.createObjectURL(file),
      })
    );
    setNewFiles((prev) => [...prev, ...preparedFiles]);
    if (fieldErrors.fotos) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.fotos;
        return next;
      });
    }
  };

  const handleRemoveNewFile = (preview) => {
    setNewFiles((prev) => {
      const target = prev.find((f) => f.preview === preview);
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((f) => f.preview !== preview);
    });
  };

  const handleFieldChange = (field, value) => {
    setCarData((previous) => changeCarField(previous, field, value));
    if (fieldErrors[field] || (fieldErrors.precio && (field === 'precio' || field === 'precio_ars'))) {
      setFieldErrors((previous) => clearCarFieldError(previous, field));
    }
  };

  const processInstruction = async (text) => {
    if (!text?.trim()) return;
    setIsGenerating(true);
    setTextInput('');

    try {
      const { changes, assistantMessage } = await requestCarDraft({
        text, currentState: carData, rate: usdToArsRate,
      });
      setCarData((previous) => ({ ...previous, ...changes }));

      setAssistantMessage(
        assistantMessage || '¡Listo Miguel! Actualicé los datos en la ficha de abajo. Revisala y modificá a mano lo que necesites.'
      );
    } catch (err) {
      console.error('[AdminAICreator Error]:', err);
      setAssistantMessage('Uy Miguel, hubo un problema procesando eso. ¿Podrías repetírmelo o editar los campos a mano abajo?');
    } finally {
      setIsGenerating(false);
    }
  };


  const handleFinalSubmit = async (e) => {
    e?.preventDefault();
    setFieldErrors({});

    const { isValid, errors } = validateCarForm(carData, newFiles.length);

    if (!isValid) {
      setFieldErrors(errors);
      if (errors.marca) marcaInputRef.current?.focus();
      else if (errors.modelo) modeloInputRef.current?.focus();
      else if (errors.anio) anioInputRef.current?.focus();
      else if (errors.kilometros) kmInputRef.current?.focus();
      else if (errors.precio) precioInputRef.current?.focus();

      fichaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setAssistantMessage('Miguel, revisá los campos marcados en rojo en la ficha para completar la publicación.');
      return;
    }

    try {
      await onSubmit({ values: carData, newFiles });
    } catch (err) {
      console.error('[AdminAICreator] Error al publicar:', err);
      setAssistantMessage('Hubo un problema al publicar el vehículo. Revisá tu conexión e intentá de nuevo.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4 sm:space-y-6">
      
      {/* 1. CABECERA Y CONSOLA DE CENTROAI (Copilot Superior) */}
      <section className="glass-panel overflow-hidden border border-accent-500/30 bg-gradient-to-b from-white/95 to-slate-50/90 dark:from-dm-950/95 dark:to-dm-900/90 shadow-xl">
        <header className="px-3.5 py-3 sm:px-5 sm:py-3.5 bg-slate-900 dark:bg-black text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <Sparkles className="h-5 w-5 text-amber-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-semibold tracking-tight text-white">
              CentroAI Copilot
            </h2>
          </div>

          <button
            onClick={onCancel}
            type="button"
            className="flex items-center gap-1 sm:gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs text-white transition cursor-pointer"
            title="Cancelar y volver a la tabla"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Cancelar</span>
          </button>
        </header>

        {/* Mensajes del Asistente */}
        {(assistantMessage || isGenerating) && (
          <div 
            ref={chatMessagesRef}
            className="p-3.5 sm:p-4 max-h-32 sm:max-h-40 overflow-y-auto overscroll-contain space-y-2.5"
          >
            {assistantMessage && (
              <div className="flex gap-3 items-start">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-100 dark:bg-accent-500/20 text-accent-600 dark:text-accent-400">
                  <Bot className="h-3.5 w-3.5" />
                </div>
                <div className="bg-slate-100 dark:bg-dm-900 rounded-2xl rounded-tl-none px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 dark:text-dm-100 max-w-2xl leading-relaxed">
                  {assistantMessage}
                </div>
              </div>
            )}

            {isGenerating && (
              <div className="flex gap-2.5 items-center text-slate-500 dark:text-dm-400 text-xs sm:text-sm">
                <Loader2 className="w-4 h-4 animate-spin text-accent-500" />
                <span>Analizando datos del vehículo con CentroAI...</span>
              </div>
            )}
          </div>
        )}

        {/* Input de Voz y Texto */}
        <div className="border-t border-slate-200/80 dark:border-dm-800 bg-white dark:bg-slate-950">
          <ChatVoiceIndicator
            isListening={isListening}
            isVoiceProcessing={isVoiceProcessing}
            voiceError={voiceError}
            isVoiceErrorDismissed={isVoiceErrorDismissed}
            onDismissVoiceError={() => {
              setIsVoiceErrorDismissed(true);
              setVoiceError('');
            }}
            onCancelVoice={() => stopListening(false)}
          />
          <ChatInputForm
            input={textInput}
            setInput={setTextInput}
            inputRef={inputRef}
            isLoading={isGenerating}
            isListening={isListening}
            isVoiceProcessing={isVoiceProcessing}
            isVoiceSupported={isVoiceSupported}
            placeholder="Escribí o dictá los datos del auto..."
            onSubmit={() => {
              if (isListening) {
                stopListening(true);
              } else {
                processInstruction(textInput);
              }
            }}
            onCancelResponse={() => setIsGenerating(false)}
            onCancelVoice={() => stopListening(false)}
            onToggleVoice={() => {
              if (isListening) {
                stopListening(true);
              } else {
                setIsVoiceErrorDismissed(false);
                startListening(textInput);
              }
            }}
          />
        </div>
      </section>

      {/* 2. FICHA DEL VEHÍCULO Y FOTOS (Idéntico formato y orden a AutoForm) */}
      <section ref={fichaRef} className="glass-panel p-4 sm:p-6 lg:p-7">
        <div className="mb-4 sm:mb-6 flex items-center justify-between">
          <h2 className="text-lg sm:text-xl lg:text-2xl font-bold text-slate-900 dark:text-white">
            Ficha del Vehículo
          </h2>

          {newFiles.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
              <ImageIcon className="w-3.5 h-3.5" />
              {newFiles.length} foto{newFiles.length > 1 ? 's' : ''} seleccionada{newFiles.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <form noValidate onSubmit={handleFinalSubmit} className="space-y-4 sm:space-y-6">
          <CarFieldsGrid
            values={carData}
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

          {/* Administrador de Fotos al final, idéntico a AutoForm */}
          <div className="space-y-2">
            <label className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-dm-200">
              Fotos del vehículo <span className="text-rose-500">*</span>
            </label>
            <ImageManager
              newFiles={newFiles}
              onFilesSelected={handleFilesSelected}
              onRemoveNewFile={handleRemoveNewFile}
              existingPhotos={EMPTY_PHOTOS}
              onRemoveExistingPhoto={noop}
              onReorderExistingPhotos={noop}
            />
            {fieldErrors.fotos && (
              <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-500/10 p-3 sm:p-4 text-xs sm:text-sm font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2.5 animate-in fade-in duration-150">
                <AlertCircle className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-rose-500" />
                <span>{fieldErrors.fotos}</span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row pt-1">
            <button type="submit" disabled={saving || isGenerating} className="btn-primary">
              {saving ? 'Publicando...' : 'Publicar vehículo'}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="btn-secondary"
            >
              Cancelar
            </button>
          </div>
        </form>
      </section>

    </div>
  );
}
