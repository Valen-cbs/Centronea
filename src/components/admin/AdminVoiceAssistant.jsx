import React, { useState, useRef, useEffect } from 'react';
import { Mic, Loader2, AlertCircle, Volume2, ArrowRight, X, Square, Edit2 } from 'lucide-react';
import { useVoiceInput } from '../../hooks/useVoiceInput.js';
import { requestCarDraft } from '../../services/carDraftService.js';
import { useConfig } from '../../contexts/ConfigContext.jsx';

/**
 * AdminVoiceAssistant - Botón Inteligente de Carga de Vehículos por Voz.
 * Permite transcripción y feedback en tiempo real mientras el admin habla,
 * cancelación real de la consulta a la IA (AbortController, patrón CentroAI),
 * y carga directa de datos en la ficha sin desplegables ni notificaciones invasivas.
 */
export default function AdminVoiceAssistant({ currentState, onApplyDraft, className = '', label = 'Cargar con voz' }) {
  const { usdToArsRate } = useConfig();
  const [transcript, setTranscript] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState(null);
  const transcriptRef = useRef('');
  const feedbackTimerRef = useRef(null);
  const abortControllerRef = useRef(null);
  const tickerContainerRef = useRef(null);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // Detección de desbordamiento horizontal sin auto-scroll forzado que expulse el texto fuera de vista.
  // Mantiene visible el inicio de la locución y cumple estrictamente con la Regla 3 (sin tocar window.scrollY).
  useEffect(() => {
    const el = tickerContainerRef.current;
    if (!el) return;

    if (!transcript) {
      el.scrollLeft = 0;
      setIsOverflowing(false);
      return;
    }

    const hasOverflow = el.scrollWidth > el.clientWidth;
    setIsOverflowing(hasOverflow);
  }, [transcript]);

  const showFeedback = (message) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setFeedbackStatus(message);
    feedbackTimerRef.current = setTimeout(() => {
      setFeedbackStatus(null);
    }, 2500);
  };

  // Limpieza al desmontar (aborta peticiones de red activas y timers)
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const {
    isListening,
    isProcessing: isVoiceProcessing,
    isSupported: isVoiceSupported,
    errorMessage: voiceError,
    startListening,
    stopListening,
    cancelListening,
  } = useVoiceInput({
    scrollRef: tickerContainerRef,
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
    if (voiceError) {
      showFeedback('Error de micrófono');
    }
  }, [voiceError]);

  /**
   * Procesa la voz con Gemini.
   * Asigna un AbortController para permitir la detención real de la petición HTTP.
   */
  const processVoice = async (textToProcess) => {
    const cleanText = (textToProcess || transcriptRef.current || transcript).trim();
    if (!cleanText) {
      showFeedback('No se detectó voz');
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsDrafting(true);
    setFeedbackStatus(null);

    try {
      const { changes } = await requestCarDraft(
        {
          text: cleanText,
          currentState,
          rate: usdToArsRate || 1500,
        },
        { signal: controller.signal }
      );

      if (controller.signal.aborted) return;

      if (changes && Object.keys(changes).length > 0) {
        onApplyDraft(changes);
        // Sin notificaciones post-carga: los datos se muestran cargados directamente en el formulario
      } else {
        showFeedback('No se detectaron datos');
      }
    } catch (err) {
      if (controller.signal.aborted || err?.name === 'AbortError' || err?.message?.includes('aborted')) {
        // Cancelado voluntariamente por el usuario al presionar el botón de Detener
        return;
      }
      console.error('[AdminVoiceAssistant Error]:', err);
      showFeedback('Error al procesar');
    } finally {
      if (!controller.signal.aborted) {
        setIsDrafting(false);
        setTranscript('');
        transcriptRef.current = '';
        abortControllerRef.current = null;
        setIsEditing(false);
      }
    }
  };

  const isBusy = isDrafting || isVoiceProcessing;

  /**
   * Cancela de forma real la consulta a la IA a nivel de red y resetea el estado.
   */
  const handleAbortQuery = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    cancelListening();
    setIsDrafting(false);
    setTranscript('');
    transcriptRef.current = '';
    setIsEditing(false);
  };

  /**
   * Finaliza la escucha y envía la transcripción acumulada a Gemini.
   */
  const handleSend = () => {
    const current = (transcriptRef.current || transcript).trim();
    if (current) {
      stopListening(false);
      processVoice(current);
      return;
    }

    if (isListening) {
      stopListening(true);
      return;
    }

    showFeedback('No se detectó voz');
  };

  /**
   * Cancela la escucha sin procesar audio.
   */
  const handleCancel = () => {
    cancelListening();
    setTranscript('');
    transcriptRef.current = '';
    setFeedbackStatus(null);
    setIsEditing(false);
  };

  const handleClickStart = () => {
    if (isBusy) return;

    if (!isVoiceSupported) {
      showFeedback('Navegador no compatible');
      return;
    }

    setTranscript('');
    transcriptRef.current = '';
    setFeedbackStatus(null);
    setIsEditing(false);
    startListening('');
  };

  // 1. Estado: Procesando con IA (con botón lateral para Detener real - Patrón CentroAI)
  if (isBusy) {
    return (
      <div className={`flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto max-w-full min-w-0 ${className}`}>
        <div
          className="inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 rounded-xl border px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold border-accent-300 bg-accent-50 text-accent-700 dark:border-accent-500/40 dark:bg-accent-500/10 dark:text-accent-300 shadow-xs cursor-wait min-w-0 flex-1 sm:flex-initial"
          title="Procesando datos del vehículo con IA..."
        >
          <Loader2 className="w-4 h-4 animate-spin text-accent-500 shrink-0" />
          <span className="truncate">Procesando datos con IA...</span>
        </div>

        <button
          type="button"
          onClick={handleAbortQuery}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-white dark:bg-dm-900 px-2.5 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:border-rose-300 transition-all shadow-xs cursor-pointer active:scale-95 ring-1 ring-rose-500/20 shrink-0"
          title="Detener consulta a la IA"
          aria-label="Detener consulta a la IA"
        >
          <Square className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
          <span>Detener</span>
        </button>
      </div>
    );
  }

  // 2. Estado: Escuchando (Grabación en curso + transcripción y feedback en tiempo real)
  if (isListening) {
    return (
      <div className={`flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto max-w-full min-w-0 ${className}`}>
        <button
          type="button"
          onClick={handleSend}
          className="inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 rounded-xl border px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer border-rose-400 dark:border-rose-500/60 bg-rose-50/90 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 shadow-xs animate-pulse shrink-0 w-full sm:w-auto"
          title="Tocá para finalizar dictado y cargar datos en la ficha"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
          </span>
          <Mic className="w-4 h-4 text-rose-500 shrink-0" />
          <span>Escuchando...</span>
        </button>

        {/* Barra de transcripción de voz en tiempo real con ticker legible y control de edición */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-3 py-1.5 sm:py-2 shadow-xs w-full sm:w-auto sm:max-w-md min-w-0 max-w-full">
          <Volume2 className="w-3.5 h-3.5 text-accent-500 animate-pulse shrink-0" />
          
          <div
            ref={tickerContainerRef}
            className={`min-w-0 flex-1 overflow-hidden whitespace-nowrap scroll-smooth select-text ${
              isOverflowing && !isEditing
                ? '[mask-image:linear-gradient(to_right,transparent_0%,black_16px,black_100%)] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_16px,black_100%)]'
                : ''
            }`}
            title={transcript ? `${transcript} (Clic para editar)` : 'Hablá ahora...'}
          >
            {isEditing ? (
              <input
                type="text"
                value={transcript}
                onChange={(e) => {
                  setTranscript(e.target.value);
                  transcriptRef.current = e.target.value;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setIsEditing(false);
                    handleSend();
                  } else if (e.key === 'Escape') {
                    setIsEditing(false);
                  }
                }}
                autoFocus
                className="w-full bg-transparent text-xs text-slate-800 dark:text-dm-100 outline-none border-b border-accent-500/70 py-0.5 px-0.5"
              />
            ) : (
              <span
                onClick={() => setIsEditing(true)}
                className="inline-block whitespace-nowrap text-xs text-slate-800 dark:text-dm-100 cursor-text hover:text-accent-600 dark:hover:text-accent-400 transition-colors min-w-full"
                title="Hacé clic para editar el texto antes de cargar"
              >
                {transcript ? (
                  <span className="font-medium">“{transcript}”</span>
                ) : (
                  <span className="text-slate-400 dark:text-dm-400 italic">Hablá ahora...</span>
                )}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsEditing((prev) => !prev)}
            className="rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-dm-200 transition cursor-pointer shrink-0"
            title={isEditing ? 'Confirmar texto' : 'Editar texto'}
            aria-label={isEditing ? 'Confirmar texto' : 'Editar texto'}
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleSend}
            className="inline-flex items-center gap-1 rounded-lg bg-accent-500 hover:bg-accent-600 text-white px-2 py-1 text-xs font-semibold shadow-xs cursor-pointer transition active:scale-95 shrink-0"
            title="Enviar a la ficha"
            aria-label="Cargar"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span className="inline">Cargar</span>
          </button>

          <button
            type="button"
            onClick={handleCancel}
            className="rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-dm-200 transition cursor-pointer shrink-0"
            title="Cancelar dictado"
            aria-label="Cancelar dictado"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // 3. Estado: Feedback transitorio (Error o sin datos detectados)
  if (feedbackStatus) {
    return (
      <button
        type="button"
        onClick={handleClickStart}
        className={`inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 rounded-xl border px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 shadow-xs min-w-0 max-w-full ${className}`}
        title={feedbackStatus}
      >
        <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
        <span className="truncate">{feedbackStatus}</span>
      </button>
    );
  }

  // 4. Estado: Inactivo (Idle)
  return (
    <button
      type="button"
      onClick={handleClickStart}
      className={`inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 rounded-xl border px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 text-slate-700 dark:text-dm-200 hover:border-slate-300 dark:hover:border-dm-600 hover:bg-slate-50 dark:hover:bg-dm-800 shadow-xs shrink-0 ${className}`}
      title="Cargar o modificar datos por voz con IA"
    >
      <Mic className="w-4 h-4 text-accent-500 shrink-0" />
      <span>{label}</span>
    </button>
  );
}
