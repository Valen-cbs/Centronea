import React, { useState, useRef, useEffect } from 'react';
import { Mic, ArrowRight, Loader2, CheckCircle2, AlertCircle, X, RotateCcw, Volume2 } from 'lucide-react';
import { useVoiceInput } from '../../hooks/useVoiceInput.js';
import { requestCarDraft } from '../../services/carDraftService.js';
import { useConfig } from '../../contexts/ConfigContext.jsx';

/**
 * AdminVoiceAssistant - Asistente de voz desplegable compacto para carga de vehículos.
 * Desplegable flotante, ultra-compacto, sin texto, profesional.
 */
export default function AdminVoiceAssistant({ currentState, onApplyDraft, isOpen, onClose }) {
  const { usdToArsRate } = useConfig();
  const [transcript, setTranscript] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [lastDraftSummary, setLastDraftSummary] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'listening' | 'transcribing' | 'processing' | 'success' | 'error'
  const transcriptRef = useRef('');
  const popoverRef = useRef(null);

  // Cerrar al presionar Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const processVoice = async (textToProcess) => {
    const cleanText = (textToProcess || transcriptRef.current || transcript).trim();
    if (!cleanText) {
      setErrorMessage('No se detectó audio con datos del vehículo.');
      setStatus('error');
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

        const summaryParts = [];
        if (changes.marca || changes.modelo) summaryParts.push(`${changes.marca || ''} ${changes.modelo || ''}`.trim());
        if (changes.anio) summaryParts.push(changes.anio);
        if (changes.precio) summaryParts.push(`USD ${changes.precio.toLocaleString('es-AR')}`);
        else if (changes.precio_ars) summaryParts.push(`$${changes.precio_ars.toLocaleString('es-AR')} ARS`);
        if (changes.estado) summaryParts.push(changes.estado);

        setLastDraftSummary(summaryParts.join(' • '));
        setStatus('success');
      } else {
        setErrorMessage('No se pudieron extraer datos del auto en lo dictado.');
        setStatus('error');
      }
    } catch (err) {
      console.error('[AdminVoiceAssistant Error]:', err);
      setErrorMessage(err?.message || 'Ocurrió un error al procesar los datos con la IA.');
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
    onStop: () => {},
  });

  useEffect(() => {
    if (isListening) {
      setStatus('listening');
    } else if (isVoiceProcessing) {
      setStatus('transcribing');
    }
  }, [isListening, isVoiceProcessing]);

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

  const handleSend = () => {
    if (isListening) {
      // stopListening con autoSend=true envía automáticamente en onTranscript al terminar de transcribir
      stopListening(true);
      return;
    }
    const current = (transcriptRef.current || transcript).trim();
    if (current) {
      processVoice(current);
    } else {
      setErrorMessage('Por favor dictá los datos del auto.');
      setStatus('error');
    }
  };

  const handleCancel = () => {
    if (isListening) {
      stopListening(false);
    }
    setTranscript('');
    transcriptRef.current = '';
    setStatus('idle');
  };

  if (!isOpen) return null;

  return (
    <div
      ref={popoverRef}
      className="absolute right-0 top-full mt-2 w-[calc(100vw-2.5rem)] sm:w-96 z-40 rounded-2xl border border-slate-200 dark:border-dm-700 bg-white/95 dark:bg-dm-900/95 backdrop-blur-xl p-3.5 sm:p-4 shadow-2xl ring-1 ring-black/5 animate-in fade-in zoom-in-95 duration-150"
    >
      {/* Header del desplegable */}
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-dm-800 pb-2">
        <div className="flex items-center gap-1.5">
          <div className="flex h-5 w-5 items-center justify-center rounded-md bg-accent-500/10 text-accent-600 dark:text-accent-400">
            <Mic className="h-3 w-3" />
          </div>
          <span className="text-xs font-bold text-slate-900 dark:text-white">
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
          title="Cerrar"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Contenido según estado */}
      <div className="pt-2.5">
        {/* 1. IDLE: Botón para empezar */}
        {status === 'idle' && (
          <div className="flex flex-col items-center py-2 text-center space-y-2">
            <button
              type="button"
              onClick={handleStartRecording}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-accent-500 hover:bg-accent-600 text-white shadow-md shadow-accent-500/20 transition-transform active:scale-95 cursor-pointer"
              title="Comenzar a hablar"
            >
              <Mic className="h-5 w-5" />
            </button>
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-dm-100">
                Tocá el micrófono y dictá los datos
              </p>
              <p className="text-[11px] text-slate-500 dark:text-dm-400 mt-0.5">
                Marca, modelo, año, km, precio en pesos o USD y estado.
              </p>
            </div>
            {!isVoiceSupported && (
              <p className="text-[11px] text-rose-500 font-medium">
                Tu navegador no soporta micrófono directo.
              </p>
            )}
          </div>
        )}

        {/* 2. LISTENING: Grabando con animación y flecha */}
        {status === 'listening' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                </span>
                <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  Escuchando... hablá ahora
                </span>
              </div>
              <button
                type="button"
                onClick={handleCancel}
                className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-dm-300 cursor-pointer"
              >
                Cancelar
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-950 p-2.5 flex items-center justify-between gap-2">
              <div className="flex items-start gap-1.5 flex-1 min-w-0">
                <Volume2 className="h-3.5 w-3.5 text-accent-500 shrink-0 mt-0.5 animate-pulse" />
                <p className="text-xs text-slate-800 dark:text-dm-100 leading-snug break-words">
                  {transcript ? (
                    <span>&ldquo;{transcript}&rdquo;</span>
                  ) : (
                    <span className="text-slate-400 dark:text-dm-500 italic">Dictá los datos del auto...</span>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={handleSend}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-500 text-white shadow-sm hover:bg-accent-600 transition cursor-pointer"
                title="Enviar a la ficha"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* 3. PROCESSING / TRANSCRIBING */}
        {(status === 'processing' || status === 'transcribing' || isDrafting || isVoiceProcessing) && (
          <div className="flex flex-col items-center py-3 text-center space-y-1.5">
            <Loader2 className="h-5 w-5 animate-spin text-accent-500" />
            <p className="text-xs font-semibold text-slate-800 dark:text-dm-100">
              {status === 'transcribing' || isVoiceProcessing ? 'Transcribiendo audio...' : 'Procesando datos con IA...'}
            </p>
          </div>
        )}

        {/* 4. SUCCESS */}
        {status === 'success' && (
          <div className="space-y-2">
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-500/10 p-2.5 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0 flex-1">
                <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  Ficha cargada con éxito
                </p>
                {lastDraftSummary && (
                  <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                    {lastDraftSummary}
                  </p>
                )}
                <p className="text-[10px] text-emerald-700 dark:text-emerald-400">
                  Datos aplicados al formulario abajo.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={handleStartRecording}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-dm-200 hover:bg-slate-50 transition cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Dictar otro</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center rounded-lg bg-slate-900 dark:bg-white px-2.5 py-1 text-[11px] font-semibold text-white dark:text-slate-900 hover:opacity-90 transition cursor-pointer"
              >
                <span>Listo</span>
              </button>
            </div>
          </div>
        )}

        {/* 5. ERROR */}
        {status === 'error' && (
          <div className="space-y-2">
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-500/10 p-2.5 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <p className="text-xs text-rose-700 dark:text-rose-300">
                {errorMessage || 'Error al procesar el dictado.'}
              </p>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={handleStartRecording}
                className="inline-flex items-center gap-1 rounded-lg bg-accent-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-accent-600 transition cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reintentar</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
