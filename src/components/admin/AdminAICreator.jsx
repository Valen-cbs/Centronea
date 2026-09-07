import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Upload, Mic, Trash2, Send, Car, Loader2, ArrowRight, Bot, X } from 'lucide-react';
import { useVoiceInput } from '../../hooks/useVoiceInput.js';

export default function AdminAICreator({ onCancel, onSubmit, saving }) {
  const [newFiles, setNewFiles] = useState([]);
  const [carData, setCarData] = useState({});
  const [assistantMessage, setAssistantMessage] = useState('Hola Miguel. Subí algunas fotos y contame los detalles del auto por micrófono o escribilos abajo.');
  const [isGenerating, setIsGenerating] = useState(false);
  const [textInput, setTextInput] = useState('');
  
  // Custom hook for voice
  const {
    isListening,
    isProcessing,
    startListening,
    stopListening,
    errorMessage: voiceError,
    setErrorMessage
  } = useVoiceInput({
    onTranscript: (spokenText) => {
      if (spokenText.trim()) {
        processInstruction(spokenText);
      }
    }
  });

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  // Auto-scroll para el mensaje
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [assistantMessage, carData]);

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

  const processInstruction = async (text) => {
    if (!text.trim()) return;
    setIsGenerating(true);
    setTextInput('');

    try {
      const token = sessionStorage.getItem('adminToken');
      const res = await fetch('/api/parse-car', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          text,
          currentState: carData
        })
      });
      
      if (!res.ok) throw new Error('Error al procesar la instrucción con IA');
      const data = await res.json();
      
      const { respuestaAsistente, ...newCarData } = data.result;
      setCarData(newCarData);
      setAssistantMessage(respuestaAsistente || 'Actualicé los datos. ¿Te parece bien así?');
    } catch (err) {
      console.error(err);
      setAssistantMessage('Uy, hubo un error procesando eso. ¿Me lo podés repetir?');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleTextSubmit = (e) => {
    e.preventDefault();
    if (textInput.trim()) {
      processInstruction(textInput);
    }
  };

  const handleFinalSubmit = () => {
    if (!carData.marca || !carData.modelo) {
      setAssistantMessage('Faltan datos obligatorios como la marca o el modelo. ¡Decime cuáles son!');
      return;
    }
    if (newFiles.length === 0) {
      setAssistantMessage('No te olvides de subir al menos una foto del auto.');
      return;
    }
    
    // Preparar el formData al igual que en AutoForm
    const formData = new FormData();
    Object.entries(carData).forEach(([key, value]) => {
      if (value !== null && value !== undefined) {
        formData.append(key, value.toString());
      }
    });
    // Si no definió estado, forzar Usado
    if (!carData.estado) formData.append('estado', 'Usado');

    newFiles.forEach((file) => formData.append('newPhotos', file));
    
    onSubmit(formData);
  };

  return (
    <section className="glass-panel relative z-10 overflow-hidden ring-1 ring-accent-500/30">
      {/* Decorative gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-accent-500/10 via-transparent to-transparent opacity-50 pointer-events-none" />

      <div className="relative p-6 sm:p-8">
        <header className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-500 to-accent-600 text-white shadow-lg shadow-accent-500/20">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Carga con Inteligencia Artificial
              </h2>
              <p className="text-sm font-medium text-slate-500 dark:text-dm-400">
                Dictale a CentroAI y dejá que arme la publicación.
              </p>
            </div>
          </div>
          
          <button
            onClick={onCancel}
            type="button"
            className="rounded-full bg-slate-100 p-2 text-slate-500 hover:bg-slate-200 dark:bg-dm-800 dark:text-dm-300 dark:hover:bg-dm-700 transition"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Lado Izquierdo: Fotos y Previsualización */}
          <div className="space-y-6">
            
            {/* Dropzone de fotos */}
            <div>
              <h3 className="mb-3 text-sm font-semibold text-slate-700 dark:text-dm-300">1. Fotos del Vehículo</h3>
              <div 
                className="relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-dm-700 bg-slate-50 dark:bg-dm-900/50 p-6 transition-colors hover:bg-slate-100 dark:hover:bg-dm-800"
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
                <Upload className="mb-2 h-8 w-8 text-slate-400" />
                <p className="text-sm font-medium text-slate-600 dark:text-dm-300 text-center">
                  Hacé clic para seleccionar fotos<br/>
                  <span className="text-xs font-normal text-slate-500">JPG, PNG o WEBP (máximo 5MB por foto)</span>
                </p>
              </div>

              {newFiles.length > 0 && (
                <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
                  {newFiles.map((f) => (
                    <div key={f.preview} className="relative h-20 w-24 shrink-0 rounded-lg overflow-hidden ring-1 ring-slate-200 dark:ring-dm-700 shadow-sm group">
                      <img src={f.preview} alt="preview" className="h-full w-full object-cover" />
                      <button
                        onClick={(e) => { e.stopPropagation(); handleRemoveFile(f.preview); }}
                        className="absolute top-1 right-1 bg-black/50 p-1 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ficha Previsualización */}
            <div className="rounded-2xl border border-slate-200 dark:border-dm-800 bg-white/50 dark:bg-dm-900/50 p-5 backdrop-blur-sm">
              <h3 className="mb-4 text-sm font-semibold text-slate-700 dark:text-dm-300 flex items-center gap-2">
                <Car className="w-4 h-4 text-accent-500" />
                Ficha del Vehículo
              </h3>
              
              <div className="grid grid-cols-2 gap-y-4 gap-x-6 text-sm">
                <div>
                  <span className="block text-xs text-slate-500 dark:text-dm-400">Marca</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{carData.marca || '-'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500 dark:text-dm-400">Modelo</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{carData.modelo || '-'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500 dark:text-dm-400">Año</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{carData.anio || '-'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500 dark:text-dm-400">Kilómetros</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {carData.kilometros !== undefined && carData.kilometros !== null ? `${carData.kilometros.toLocaleString('es-AR')} km` : '-'}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500 dark:text-dm-400">Precio (USD)</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {carData.precio ? `US$ ${carData.precio.toLocaleString('es-AR')}` : '-'}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500 dark:text-dm-400">Estado</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{carData.estado || '-'}</span>
                </div>
                
                <div className="col-span-2">
                  <span className="block text-xs text-slate-500 dark:text-dm-400 mb-1">Descripción de venta</span>
                  <p className="text-slate-700 dark:text-dm-300 bg-slate-50 dark:bg-dm-950 p-3 rounded-xl border border-slate-100 dark:border-dm-800 text-xs whitespace-pre-wrap">
                    {carData.descripcion || 'Esperando descripción...'}
                  </p>
                </div>
              </div>
            </div>
            
          </div>

          {/* Lado Derecho: Interacción y Chat */}
          <div className="flex flex-col h-full justify-between rounded-3xl border border-slate-200 dark:border-dm-800 bg-white/80 dark:bg-dm-950/80 p-1">
            <div className="flex-1 overflow-y-auto p-5 space-y-4 min-h-[300px]">
              
              {/* Mensaje de la IA */}
              <div className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-100 dark:bg-accent-500/20 text-accent-600 dark:text-accent-400">
                  <Bot className="h-6 w-6" />
                </div>
                <div className="rounded-2xl rounded-tl-none bg-slate-100 dark:bg-dm-800 p-4 text-sm text-slate-800 dark:text-dm-200">
                  {assistantMessage}
                </div>
              </div>
              
              {/* Mensaje del Usuario */}
              {isListening && (
                <div className="flex gap-4 justify-end">
                   <div className="rounded-2xl rounded-tr-none bg-accent-500 p-4 text-sm text-white shadow-md shadow-accent-500/20 animate-pulse">
                    Escuchando...
                  </div>
                </div>
              )}
              
              {(isGenerating || isProcessing) && (
                 <div className="flex gap-4">
                   <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-100 dark:bg-accent-500/20 text-accent-600 dark:text-accent-400">
                     <Bot className="h-6 w-6" />
                   </div>
                   <div className="flex items-center gap-2 rounded-2xl rounded-tl-none bg-slate-100 dark:bg-dm-800 p-4 text-sm text-slate-800 dark:text-dm-200">
                     <Loader2 className="h-4 w-4 animate-spin" />
                     {isProcessing ? 'Procesando audio...' : 'Procesando detalles...'}
                   </div>
                 </div>
              )}
              <div ref={messagesEndRef} />
            </div>
            
            {/* Controles */}
            <div className="p-3 bg-white dark:bg-dm-900 rounded-b-3xl border-t border-slate-100 dark:border-dm-800">
              <form onSubmit={handleTextSubmit} className="flex gap-2 mb-3">
                <input 
                  type="text" 
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Escribí los detalles o correcciones..."
                  className="flex-1 rounded-full border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-950 px-4 py-2.5 text-sm focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 dark:text-white"
                  disabled={isListening || isGenerating || isProcessing}
                />
                <button 
                  type="submit"
                  disabled={isListening || isGenerating || isProcessing || !textInput.trim()}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 disabled:opacity-50 dark:bg-dm-800 dark:text-dm-300"
                >
                  <Send className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={startListening}
                  onMouseUp={() => stopListening(true)}
                  onTouchStart={startListening}
                  onTouchEnd={() => stopListening(true)}
                  className={`flex h-10 w-10 items-center justify-center rounded-full transition-all ${
                    isListening 
                      ? 'bg-rose-500 text-white animate-pulse shadow-lg shadow-rose-500/40 scale-110' 
                      : 'bg-accent-100 text-accent-600 hover:bg-accent-200 dark:bg-accent-500/20 dark:text-accent-400'
                  }`}
                >
                  <Mic className="w-5 h-5" />
                </button>
              </form>
              
              <button
                type="button"
                onClick={handleFinalSubmit}
                disabled={saving || isGenerating}
                className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-slate-900 dark:bg-white px-6 py-3.5 text-sm font-semibold text-white dark:text-slate-900 transition-transform active:scale-[0.98] disabled:opacity-70"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Publicando...</span>
                  </>
                ) : (
                  <>
                    <span>Confirmar y Publicar</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      </div>
    </section>
  );
}
