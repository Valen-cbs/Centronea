import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, Upload, Trash2, Car, Loader2, ArrowRight, Bot, X, Image as ImageIcon } from 'lucide-react';
import ChatInputForm from '../chat/ChatInputForm.jsx';
import ChatVoiceIndicator from '../chat/ChatVoiceIndicator.jsx';
import { useVoiceInput } from '../../hooks/useVoiceInput.js';
import { api } from '../../lib/apiClient.js';
import { useConfig } from '../../contexts/ConfigContext.jsx';

/**
 * AdminAICreator - Carga de vehículos asistida por CentroAI y edición manual integrada.
 * 
 * Diseño enfocado y centrado (max-w-4xl mx-auto):
 * - CentroAI Copilot en la parte superior como consola de dictado y comandos de voz.
 * - Ficha completa del vehículo y fotos debajo, organizada en cuadrícula editable.
 * - Proporciones equilibradas en desktop con márgenes laterales y flujo natural en mobile.
 */
export default function AdminAICreator({ onCancel, onSubmit, saving }) {
  const { usdToArsRate } = useConfig();
  const [newFiles, setNewFiles] = useState([]);
  const [carData, setCarData] = useState({
    marca: '',
    modelo: '',
    anio: '',
    kilometros: '',
    precio: '',
    precio_ars: '',
    estado: 'Usado',
    descripcion: '',
  });
  const [assistantMessage, setAssistantMessage] = useState(
    'Hola Miguel. Podés dictarme por micrófono o escribir los datos del auto (marca, modelo, año, estado nuevo/usado, km, precio en USD o pesos). Yo armo la ficha acá abajo y vos podés corregir lo que quieras a mano antes de publicar.'
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [isVoiceErrorDismissed, setIsVoiceErrorDismissed] = useState(false);
  const inputRef = useRef(null);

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

  const fileInputRef = useRef(null);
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

  const handleFilesSelected = (e) => {
    const files = Array.from(e.target.files);
    const preparedFiles = files.map((file) =>
      Object.assign(file, {
        preview: URL.createObjectURL(file),
      })
    );
    setNewFiles((prev) => [...prev, ...preparedFiles]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemoveFile = (preview) => {
    setNewFiles((prev) => {
      const target = prev.find((f) => f.preview === preview);
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((f) => f.preview !== preview);
    });
  };

  const handleFieldChange = (field, value) => {
    setCarData((prev) => {
      const next = { ...prev, [field]: value };
      if (
        field === 'estado' &&
        value === 'Nuevo' &&
        (prev.kilometros === '' || prev.kilometros === null || prev.kilometros === undefined)
      ) {
        next.kilometros = 0;
      }
      return next;
    });
  };

  const processInstruction = async (text) => {
    if (!text?.trim()) return;
    setIsGenerating(true);
    setTextInput('');

    try {
      const data = await api.post('/api/parse-car', {
        text: text.trim(),
        currentState: carData,
      });

      const { respuestaAsistente, ...newCarData } = data.result;

      setCarData((prev) => ({
        ...prev,
        ...Object.fromEntries(
          Object.entries(newCarData).filter(([_, v]) => v !== null && v !== undefined && v !== '')
        ),
      }));

      setAssistantMessage(
        respuestaAsistente || '¡Listo Miguel! Actualicé los datos en la ficha de abajo. Revisala y modificá a mano lo que necesites.'
      );
    } catch (err) {
      console.error('[AdminAICreator Error]:', err);
      setAssistantMessage('Uy Miguel, hubo un problema procesando eso. ¿Podrías repetírmelo o editar los campos a mano abajo?');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleFinalSubmit = (e) => {
    e?.preventDefault();
    if (!carData.marca?.trim() || !carData.modelo?.trim()) {
      setAssistantMessage('Faltan datos obligatorios como la marca o el modelo. ¡Escribilos o decímelos!');
      return;
    }

    const parsedAnio = parseInt(carData.anio, 10);
    if (!carData.anio || Number.isNaN(parsedAnio) || parsedAnio < 1900 || parsedAnio > 2099) {
      setAssistantMessage('Falta indicar un año de fabricación válido (ej: 2022).');
      return;
    }

    if (!carData.estado?.trim()) {
      setAssistantMessage('Falta definir el estado del vehículo (Nuevo o Usado).');
      return;
    }

    if (newFiles.length === 0) {
      setAssistantMessage('No te olvides de subir al menos una foto del auto.');
      return;
    }

    const rawKm = carData.kilometros !== '' && carData.kilometros !== null && carData.kilometros !== undefined
      ? parseInt(carData.kilometros, 10)
      : null;
    const parsedKm = (carData.estado === 'Nuevo' && rawKm === null) ? 0 : rawKm;
    const parsedPrecio = carData.precio !== '' ? parseFloat(carData.precio) : null;
    const parsedPrecioArs = carData.precio_ars !== '' ? parseFloat(carData.precio_ars) : null;

    if (parsedPrecio === null && parsedPrecioArs === null) {
      setAssistantMessage('Recordá indicar al menos un precio de venta: en dólares (USD) o en pesos (ARS).');
      return;
    }

    onSubmit({
      values: {
        marca: carData.marca.trim(),
        modelo: carData.modelo.trim(),
        anio: parsedAnio,
        kilometros: Number.isFinite(parsedKm) ? parsedKm : null,
        precio: Number.isFinite(parsedPrecio) ? parsedPrecio : null,
        precio_ars: Number.isFinite(parsedPrecioArs) ? parsedPrecioArs : null,
        descripcion: carData.descripcion || '',
        estado: carData.estado || 'Usado',
      },
      newFiles,
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4 sm:space-y-6">
      
      {/* 1. CABECERA Y CONSOLA DE CENTROAI (Copilot Superior) */}
      <section className="glass-panel overflow-hidden border border-accent-500/30 bg-gradient-to-b from-white/95 to-slate-50/90 dark:from-dm-950/95 dark:to-dm-900/90 shadow-xl">
        <header className="px-3.5 py-3 sm:px-5 sm:py-4 bg-slate-900 dark:bg-black text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <Sparkles className="h-5 w-5 text-amber-400 shrink-0" />
            <div>
              <h2 className="text-sm sm:text-base font-semibold tracking-tight text-white">
                CentroAI Copilot
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => fichaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="flex items-center gap-1 sm:gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs text-white transition border border-white/10 cursor-pointer"
              title="Bajar directo a la ficha editable"
            >
              <span>👇 Ver ficha</span>
            </button>

            <button
              onClick={onCancel}
              type="button"
              className="flex items-center gap-1 sm:gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs text-white transition cursor-pointer"
              title="Cancelar y volver a la tabla"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Cancelar</span>
            </button>
          </div>
        </header>

        {/* Mensajes del Asistente (solo si hay respuesta o procesando) */}
        {(assistantMessage || isGenerating) && (
          <div 
            ref={chatMessagesRef}
            className="p-3.5 sm:p-5 max-h-36 sm:max-h-48 overflow-y-auto overscroll-contain space-y-2.5 sm:space-y-3"
          >
            {assistantMessage && (
              <div className="flex gap-3 items-start">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-100 dark:bg-accent-500/20 text-accent-600 dark:text-accent-400">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="bg-slate-100 dark:bg-dm-900 rounded-2xl rounded-tl-none p-3 text-xs sm:text-sm text-slate-800 dark:text-dm-100 max-w-2xl leading-relaxed">
                  {assistantMessage}
                </div>
              </div>
            )}

            {isGenerating && (
              <div className="flex gap-3 items-center text-slate-500 dark:text-dm-400 text-xs sm:text-sm">
                <Loader2 className="w-4 h-4 animate-spin text-accent-500" />
                <span>Analizando datos del vehículo con CentroAI...</span>
              </div>
            )}
          </div>
        )}

        {/* Input de Voz y Texto con idéntica distribución y estética al chat principal (sin modo LIVE) */}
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
            placeholder="Escribí o dictá los datos del auto (ej: Toyota Corolla 2021 XEI con 38000 km a 21000 USD)..."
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

      {/* 2. FICHA DEL VEHÍCULO Y FOTOS (Centro de Edición y Publicación) */}
      <section ref={fichaRef} className="glass-panel p-4 sm:p-6 lg:p-7 space-y-4 sm:space-y-6 scroll-mt-24">
        
        {/* Cabecera de la ficha */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 dark:border-dm-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-dm-800 text-slate-700 dark:text-dm-200">
              <Car className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Ficha del Vehículo
              </h3>
              <p className="text-xs text-slate-500 dark:text-dm-400">
                Se completa sola con lo que hablás con CentroAI y podés retocar cualquier campo a mano
              </p>
            </div>
          </div>

          {newFiles.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-semibold self-start sm:self-auto">
              <ImageIcon className="w-3.5 h-3.5" />
              {newFiles.length} foto{newFiles.length > 1 ? 's' : ''} lista{newFiles.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {/* A. Dropzone de fotos */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-2">
            1. Fotos del Vehículo <span className="text-rose-500">*</span>
          </label>
          <div
            className="relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-dm-700 bg-slate-50/70 dark:bg-dm-900/40 p-5 transition-colors hover:bg-slate-100 dark:hover:bg-dm-800"
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              type="file"
              multiple
              accept="image/jpeg, image/png, image/webp"
              className="hidden"
              ref={fileInputRef}
              onChange={handleFilesSelected}
            />
            <Upload className="mb-2 h-6 w-6 text-slate-400" />
            <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-dm-300 text-center">
              Hacé clic acá para seleccionar fotos del auto<br />
              <span className="text-[11px] font-normal text-slate-500">JPG, PNG o WEBP (máx. 5MB por foto)</span>
            </p>
          </div>

          {newFiles.length > 0 && (
            <div className="mt-3 flex gap-2.5 overflow-x-auto pb-2">
              {newFiles.map((f) => (
                <div key={f.preview} className="relative h-18 w-24 shrink-0 rounded-xl overflow-hidden ring-1 ring-slate-200 dark:ring-dm-700 shadow-sm group">
                  <img src={f.preview} alt="preview" className="h-full w-full object-cover" />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveFile(f.preview);
                    }}
                    className="absolute top-1 right-1 bg-black/70 p-1 rounded-full text-white hover:bg-rose-600 transition"
                    title="Eliminar foto"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* B. Formulario de campos editables */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-dm-300 mb-2">
            2. Datos del Vehículo
          </label>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {/* Marca */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-dm-400 mb-1.5">
                Marca <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={carData.marca}
                onChange={(e) => handleFieldChange('marca', e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 shadow-sm"
              />
            </div>

            {/* Modelo */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-dm-400 mb-1.5">
                Modelo y Versión <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={carData.modelo}
                onChange={(e) => handleFieldChange('modelo', e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 shadow-sm"
              />
            </div>

            {/* Año */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-dm-400 mb-1.5">
                Año <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                value={carData.anio}
                onChange={(e) => handleFieldChange('anio', e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 shadow-sm"
              />
            </div>

            {/* Kilómetros */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-dm-400 mb-1.5">
                Kilómetros <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional</span>
              </label>
              <input
                type="number"
                value={carData.kilometros !== undefined && carData.kilometros !== null ? carData.kilometros : ''}
                onChange={(e) => handleFieldChange('kilometros', e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 shadow-sm"
              />
            </div>

            {/* Precio USD */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-dm-400 mb-1.5">
                Precio (USD) <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional si cargas ARS</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">$</span>
                <input
                  type="number"
                  value={carData.precio}
                  onChange={(e) => handleFieldChange('precio', e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 pl-7 pr-3.5 py-2.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400 focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 shadow-sm"
                />
              </div>
            </div>

            {/* Precio ARS (Pesos) */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-dm-400 mb-1.5">
                Precio (ARS) <span className="font-normal text-slate-400 dark:text-dm-400">- Opcional si cargas USD</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">$</span>
                <input
                  type="number"
                  value={carData.precio_ars}
                  onChange={(e) => handleFieldChange('precio_ars', e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 pl-7 pr-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 shadow-sm"
                />
              </div>
            </div>

            {/* Estado */}
            <div className="sm:col-span-2 md:col-span-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-dm-400 mb-1.5">
                Estado <span className="text-rose-500">*</span>
              </label>
              <select
                value={carData.estado || 'Usado'}
                onChange={(e) => handleFieldChange('estado', e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 shadow-sm"
              >
                <option value="Usado">Usado</option>
                <option value="Nuevo">Nuevo (0km)</option>
              </select>
            </div>

            {/* Descripción */}
            <div className="sm:col-span-2 md:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-dm-400 mb-1.5">
                Descripción
              </label>
              <textarea
                rows={3}
                value={carData.descripcion}
                onChange={(e) => handleFieldChange('descripcion', e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 p-3 text-xs text-slate-700 dark:text-dm-300 focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 shadow-sm"
              />
            </div>
          </div>
        </div>

        {/* Botón de Publicación Final */}
        <div className="pt-2 border-t border-slate-200/80 dark:border-dm-800">
          <button
            type="button"
            onClick={handleFinalSubmit}
            disabled={saving || isGenerating}
            className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-slate-900 dark:bg-white px-6 py-3.5 text-sm font-semibold text-white dark:text-slate-900 transition-transform active:scale-[0.98] disabled:opacity-70 shadow-lg shadow-slate-950/10"
          >
            {saving ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Publicando vehículo en stock...</span>
              </>
            ) : (
              <>
                <span>Confirmar y Publicar en Catálogo</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </>
            )}
          </button>
        </div>

      </section>

    </div>
  );
}
