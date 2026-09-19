import React, { useState, useRef, useEffect } from 'react';
import { Mic, ArrowRight, Loader2, CheckCircle2, AlertCircle, X, RotateCcw, Volume2 } from 'lucide-react';
import { useVoiceInput } from '../../hooks/useVoiceInput.js';
import { requestCarDraft } from '../../services/carDraftService.js';
import { useConfig } from '../../contexts/ConfigContext.jsx';

/**
 * AdminVoiceAssistant - Asistente de voz puro para carga de vehículos.
 * Sin formato de chat, sin inputs de texto, centrado 100% en dictado por voz intuitivo y profesional.
 */
export default function AdminVoiceAssistant({ currentState, onApplyDraft, isOpen, onClose }) {
  const { usdToArsRate } = useConfig();
  const [transcript, setTranscript] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [lastDraftSummary, setLastDraftSummary] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'listening' | 'processing' | 'success' | 'error'
  const transcriptRef = useRef('');

  const processVoice = async (textToProcess) => {
    const cleanText = (textToProcess || transcriptRef.current || transcript).trim();
    if (!cleanText) {
      setStatus('idle');
      return;
    }

    setIsDrafting(true);
    setStatus('processing');
    setErrorMessage('');

    try {
      const { changes } = await requestCarDraft({
        text: cleanText,
        currentState,
        rate: usdToArsRate,
      });

      if (changes && Object.keys(changes).length > 0) {
        onApplyDraft(changes);

        // Generar resumen conciso de lo cargado
        const summaryParts = [];
        if (changes.marca || changes.modelo) summaryParts.push(`${changes.marca || ''} ${changes.modelo || ''}`.trim());
        if (changes.anio) summaryParts.push(changes.anio);
        if (changes.precio) summaryParts.push(`USD ${changes.precio.toLocaleString('es-AR')}`);
        else if (changes.precio_ars) summaryParts.push(`$${changes.precio_ars.toLocaleString('es-AR')} ARS`);
        if (changes.estado) summaryParts.push(changes.estado);

        setLastDraftSummary(summaryParts.join(' • '));
        setStatus('success');
      } else {
        setErrorMessage('No se pudieron extraer datos válidos del audio. Por favor intentá de nuevo.');
        setStatus('error');
      }
    } catch (err) {
      console.error('[AdminVoiceAssistant Error]:', err);
      setErrorMessage(err?.message || 'Ocurrió un error al procesar la instrucción de voz.');
      setStatus('error');
    } finally {
      setIsDrafting(false);
    }
  };

  const {
    isListening,
    isProcessing: isVoiceProcessing,
    isSupported: isVoiceSupported,
    errorMessage: voiceError,
    startListening,
    stopListening,
  } = useVoiceInput({
    onTranscript: (spokenText, autoSend = false) => {
      const clean = (spokenText || '').trim();
      if (!clean) return;
      setTranscript(clean);
      transcriptRef.current = clean;
      if (autoSend) {
        processVoice(clean);
      }
    },
    onStop: () => {
      // Si terminó de hablar y no fue autoSend
    },
  });

  // Sincronizar estado visual de escucha
  useEffect(() => {
    if (isListening) {
      setStatus('listening');
    }
  }, [isListening]);

  // Si hay error en el micrófono
  useEffect(() => {
    if (voiceError) {
      setErrorMessage(voiceError);
      setStatus('error');
    }
  }, [voiceError]);

  const handleStartRecording = () => {
    setTranscript('');
    transcriptRef.current = '';
    setErrorMessage('');
    setStatus('listening');
    startListening('');
  };

  const handleSendRecording = () => {
    if (isListening) {
      stopListening(false);
    }
    const current = transcriptRef.current || transcript;
    if (current.trim()) {
      processVoice(current);
    }
  };

  const handleCancelRecording = () => {
    if (isListening) {
      stopListening(false);
    }
    setTranscript('');
    transcriptRef.current = '';
    setStatus('idle');
  };

  const handleResetForNewVoice = () => {
    setTranscript('');
    transcriptRef.current = '';
    setLastDraftSummary(null);
    setStatus('idle');
  };

  if (!isOpen) return null;

  return (
    <div className="mb-4 sm:mb-6 rounded-2xl border border-accent-500/30 bg-gradient-to-b from-white to-slate-50/80 dark:from-dm-900 dark:to-dm-950 p-4 sm:p-5 shadow-lg transition-all animate-in fade-in slide-in-from-top-2 duration-200">
      
      {/* Cabecera del desplegable */}
      <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-dm-800 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-500/10 text-accent-600 dark:text-accent-400">
            <Mic className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            Carga de vehículo por voz
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isListening) stopListening(false);
            onClose();
          }}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-dm-800 dark:hover:text-dm-200 transition cursor-pointer"
          title="Cerrar dictado"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Contenido según estado */}
      <div className="pt-4">

        {/* 1. ESTADO: Reposo / Listo para dictar */}
        {status === 'idle' && (
          <div className="flex flex-col items-center justify-center py-4 text-center space-y-3">
            <button
              type="button"
              onClick={handleStartRecording}
              className="group relative flex h-16 w-16 items-center justify-center rounded-full bg-accent-500 text-white shadow-md shadow-accent-500/25 transition-transform hover:scale-105 active:scale-95 cursor-pointer"
              title="Comenzar a hablar"
            >
              <Mic className="h-7 w-7" />
            </button>
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-dm-100">
                Tocá el micrófono y dictá los datos del auto
              </p>
              <p className="text-xs text-slate-500 dark:text-dm-400 mt-0.5">
                Podés indicar marca, modelo, año, kilometraje, precio en pesos o USD y estado.
              </p>
            </div>
            {!isVoiceSupported && (
              <p className="text-xs text-rose-500 font-medium">
                Tu navegador no soporta reconocimiento de voz directo.
              </p>
            )}
          </div>
        )}

        {/* 2. ESTADO: Escuchando (Grabación en vivo con visualización de habla y flecha de enviar) */}
        {status === 'listening' && (
          <div className="space-y-4 py-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500" />
                </span>
                <span className="text-xs sm:text-sm font-semibold text-rose-600 dark:text-rose-400">
                  Escuchando tu voz... hablá ahora
                </span>
              </div>

              <button
                type="button"
                onClick={handleCancelRecording}
                className="text-xs text-slate-500 hover:text-slate-700 dark:text-dm-400 dark:hover:text-dm-200 cursor-pointer"
              >
                Cancelar
              </button>
            </div>

            {/* Visualizador de lo que Miguel va diciendo */}
            <div className="min-h-16 rounded-xl border border-slate-200 dark:border-dm-700 bg-slate-50/70 dark:bg-dm-950 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 flex-1 min-w-0">
                <Volume2 className="h-4 w-4 text-accent-500 shrink-0 mt-0.5 animate-pulse" />
                <p className="text-xs sm:text-sm text-slate-800 dark:text-dm-100 leading-relaxed break-words">
                  {transcript ? (
                    <span>&ldquo;{transcript}&rdquo;</span>
                  ) : (
                    <span className="text-slate-400 dark:text-dm-500 italic">Dictá los datos del auto...</span>
                  )}
                </p>
              </div>

              {/* Flecha de enviar */}
              <button
                type="button"
                onClick={handleSendRecording}
                disabled={!transcript.trim()}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-500 text-white shadow-sm transition hover:bg-accent-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                title="Enviar y cargar en la ficha"
              >
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}

        {/* 3. ESTADO: Procesando con IA */}
        {(status === 'processing' || isDrafting || isVoiceProcessing) && (
          <div className="flex flex-col items-center justify-center py-6 text-center space-y-2.5">
            <Loader2 className="h-8 w-8 animate-spin text-accent-500" />
            <p className="text-sm font-semibold text-slate-800 dark:text-dm-100">
              Procesando datos del vehículo con IA...
            </p>
            <p className="text-xs text-slate-500 dark:text-dm-400">
              Extrayendo especificaciones y calculando cotizaciones...
            </p>
          </div>
        )}

        {/* 4. ESTADO: Confirmación Final Exitosa */}
        {status === 'success' && (
          <div className="space-y-3.5 py-2">
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-500/10 p-3.5 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                  Ficha cargada con éxito
                </p>
                {lastDraftSummary && (
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    {lastDraftSummary}
                  </p>
                )}
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  Los datos se aplicaron automáticamente al formulario de abajo. Podés revisarlos o agregar fotos para publicar.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleResetForNewVoice}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-dm-200 hover:bg-slate-50 dark:hover:bg-dm-800 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Dictar otra corrección</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white px-3.5 py-1.5 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 transition cursor-pointer"
              >
                <span>Listo, continuar en la ficha</span>
              </button>
            </div>
          </div>
        )}

        {/* 5. ESTADO: Error */}
        {status === 'error' && (
          <div className="space-y-3 py-2">
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-500/10 p-3.5 flex items-start gap-2.5">
              <AlertCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
                  No se pudo completar el dictado
                </p>
                <p className="text-xs text-rose-700 dark:text-rose-300">
                  {errorMessage || 'Ocurrió un problema de comunicación o reconocimiento.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleStartRecording}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-accent-600 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reintentar dictado</span>
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
