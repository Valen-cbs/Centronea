import { useState, useRef, useEffect } from 'react';
import { Mic, Loader2, AlertCircle, ArrowRight, X, Square, Edit2 } from 'lucide-react';
import { useVoiceInput } from '../../hooks/useVoiceInput.js';
import { requestCarDraft } from '../../services/carDraftService.js';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import './admin-voice.css';

type DraftInput = Parameters<typeof requestCarDraft>[0];
type DraftChanges = Awaited<ReturnType<typeof requestCarDraft>>['changes'];

/**
 * AdminVoiceAssistant - Botón Inteligente de Carga de Vehículos por Voz.
 * Permite transcripción y feedback en tiempo real mientras el admin habla,
 * cancelación real de la consulta a la IA (AbortController, patrón CentroAI),
 * y carga directa de datos en la ficha sin desplegables ni notificaciones invasivas.
 */
export default function AdminVoiceAssistant({ currentState, onApplyDraft, className = '', label = 'Cargar con voz', disabled = false }: {
  currentState: DraftInput['currentState']; onApplyDraft: (changes: DraftChanges) => void;
  className?: string; label?: string; disabled?: boolean;
}) {
  const { usdToArsRate } = useConfig();
  const [transcript, setTranscript] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<string | null>(null);
  const [assistantAnswer, setAssistantAnswer] = useState('');
  const transcriptRef = useRef('');
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const tickerContainerRef = useRef<HTMLDivElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isManualTyping, setIsManualTyping] = useState(false);
  const [manualText, setManualText] = useState('');

  useEffect(() => {
    const element = tickerContainerRef.current;
    if (element && !isEditing) element.scrollTop = element.scrollHeight;
  }, [transcript, isEditing]);

  const showFeedback = (message: string) => {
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
    isSpeaking = false,
    audioLevel = 0,
    hasLiveTranscription = false,
    isProcessing: isVoiceProcessing,
    isSupported: isVoiceSupported,
    errorMessage: voiceError,
    startListening,
    stopListening,
    cancelListening,
  } = useVoiceInput({
    monitorAudio: true,
    transcriptionContext: 'admin',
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
  });

  useEffect(() => {
    if (!disabled) return;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    cancelListening();
    setIsDrafting(false);
    setAssistantAnswer('');
    setTranscript('');
    transcriptRef.current = '';
    setIsEditing(false);
    setIsManualTyping(false);
  }, [disabled, cancelListening]);

  useEffect(() => {
    if (voiceError) {
      showFeedback(voiceError);
    }
  }, [voiceError]);

  /** Interpreta la transcripción para completar los campos de la ficha. */
  const processVoice = async (textToProcess?: string, inputMode: 'text' | 'voice' = 'voice') => {
    if (disabled) return;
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
    // Tope duro: la interfaz nunca debe quedar en "Completando ficha…" para siempre.
    let timedOut = false;
    let completed = false;
    const timeoutId = setTimeout(() => { timedOut = true; controller.abort(); }, 45000);

    setIsDrafting(true);
    setFeedbackStatus(null);
    setAssistantAnswer('');

    try {
      const { changes, assistantMessage } = await requestCarDraft(
        {
          text: cleanText,
          currentState,
          rate: usdToArsRate,
          ...(inputMode === 'voice' && { inputMode }),
        },
        { signal: controller.signal }
      );

      if (controller.signal.aborted) return;

      if (changes && Object.keys(changes).length > 0) {
        onApplyDraft(changes);
        completed = true;
        // Sin notificaciones post-carga: los datos se muestran cargados directamente en el formulario
      } else if (assistantMessage) {
        setAssistantAnswer(assistantMessage);
        completed = true;
      } else {
        showFeedback('No se detectaron datos');
      }
    } catch (err) {
      if (timedOut) {
        showFeedback('La IA tardó demasiado. Reintentá.');
        return;
      }
      if (controller.signal.aborted || (err instanceof Error && (err.name === 'AbortError' || err.message.includes('aborted')))) {
        // Cancelado voluntariamente por el usuario al presionar el botón de Detener
        return;
      }
      console.error('[AdminVoiceAssistant Error]:', err);
      const message = err instanceof Error && err.message ? err.message : '';
      showFeedback(message && message.length <= 70 ? message : 'No pudimos procesar los datos. Reintentá.');
    } finally {
      clearTimeout(timeoutId);
      // Se limpia salvo que otra consulta más nueva ya haya tomado el control.
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsDrafting(false);
        if (completed) {
          setTranscript('');
          transcriptRef.current = '';
        }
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

  /** Finaliza el dictado o aplica el texto que el administrador ya revisó. */
  const handleSend = () => {
    // Mientras graba, cerramos la captura y dejamos que la IA transcriba el
    // audio completo. Enviar el texto parcial del navegador perdía datos.
    if (isListening) {
      stopListening(true);
      return;
    }

    const current = (transcriptRef.current || transcript).trim();
    if (current) {
      processVoice(current);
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
    if (isBusy || disabled) return;

    if (!isVoiceSupported) {
      showFeedback('Navegador no compatible');
      return;
    }

    setTranscript('');
    transcriptRef.current = '';
    setFeedbackStatus(null);
    setAssistantAnswer('');
    setIsEditing(false);
    startListening('');
  };

  if (disabled) {
    return <button type="button" disabled className={`btn-secondary ${className}`}><Mic className="h-4 w-4" />{label}</button>;
  }

  // 1. Estado: Procesando con IA (con botón lateral para Detener real - Patrón CentroAI)
  if (isBusy) {
    return (
      <div className={`flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto max-w-full min-w-0 ${className}`}>
        <div
          className="inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 rounded-xl border px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold border-accent-300 bg-accent-50 text-accent-700 dark:border-accent-500/40 dark:bg-accent-500/10 dark:text-accent-300 shadow-xs cursor-wait min-w-0 flex-1 sm:flex-initial"
          title="Procesando datos del vehículo con IA..."
        >
          <Loader2 className="w-4 h-4 animate-spin text-accent-500 shrink-0" />
          <span className="truncate">{isVoiceProcessing ? 'Transcribiendo audio…' : 'Completando ficha…'}</span>
        </div>

        <button
          type="button"
          onClick={handleAbortQuery}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-white dark:bg-dm-900 px-2.5 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-all shadow-xs cursor-pointer active:scale-95 ring-1 ring-rose-500/20 shrink-0"
          title="Detener consulta a la IA"
          aria-label="Detener consulta a la IA"
        >
          <Square className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
          <span>Detener</span>
        </button>
      </div>
    );
  }

  // El texto permanece disponible para corregirlo antes de completar la ficha.
  if (isListening || (transcript && !isManualTyping)) {
    return <section className={`admin-voice-session ${className}`} aria-label="Dictado del vehículo">
      <header className="admin-voice-session-header">
        <div className="admin-voice-status" role="status">
          <span className={`admin-voice-indicator${isSpeaking ? ' is-speaking' : ''}`} aria-hidden="true"><Mic size={16} /></span>
            <div><strong>{isListening ? isSpeaking ? 'Te estoy escuchando' : 'Micrófono activo' : 'Dictado listo'}</strong><small>{isListening ? hasLiveTranscription ? 'Transcripción en vivo' : 'Esperando las primeras palabras…' : 'Podés revisar el texto antes de cargar'}</small></div>
        </div>
        <div className="admin-voice-level" aria-label={isSpeaking ? 'Voz detectada' : 'Esperando voz'}>
          {[.45, .75, 1, .6, .9, .5, .8].map((weight, index) => <span key={index} style={{ transform: `scaleY(${.12 + Math.min(1, audioLevel || (isSpeaking ? .35 : 0)) * weight})` }} />)}
        </div>
      </header>
      <div ref={tickerContainerRef} className="admin-voice-transcript" aria-label="Transcripción en vivo" aria-live="polite" aria-atomic="true">
        {isEditing ? <textarea aria-label="Editar transcripción" value={transcript} onChange={event => { setTranscript(event.target.value); transcriptRef.current = event.target.value; }} className="admin-voice-transcript-editor" autoFocus /> : transcript ? <p>{transcript}<span className="admin-voice-caret" aria-hidden="true" /></p> : <p className="admin-voice-placeholder">Hablá con naturalidad. Tu dictado aparecerá acá.</p>}
      </div>
      {!isListening && (voiceError || feedbackStatus) && <p role="alert" className="text-xs text-amber-700 dark:text-amber-300">{voiceError || feedbackStatus}</p>}
      <footer className="admin-voice-session-actions">
        <button type="button" onClick={handleCancel} className="admin-voice-cancel touch-manipulation" aria-label="Cancelar dictado"><X size={15} /><span>Cancelar</span></button>
        <button type="button" onClick={() => { if (!isEditing && isListening) stopListening(false); setIsEditing(value => !value); }} className="admin-voice-edit touch-manipulation" disabled={!transcript} aria-label={isEditing ? 'Confirmar texto' : 'Editar texto'}><Edit2 size={15} /><span>{isEditing ? 'Listo' : 'Editar'}</span></button>
        <button type="button" onClick={handleSend} className="admin-voice-apply touch-manipulation" aria-label="Cargar"><ArrowRight size={15} /><span>Cargar</span></button>
      </footer>
    </section>;
  }

  // 3. Estado: Entrada manual por texto para la IA (alternativa si el micrófono no está disponible)
  if (isManualTyping) {
    return (
      <div className={`flex items-center gap-1.5 sm:gap-2 rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-xs w-full sm:w-auto sm:max-w-md min-w-0 ${className}`}>
        <input
          type="text"
          value={manualText}
          onChange={(e) => setManualText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (manualText.trim()) {
                const text = manualText.trim();
                setIsManualTyping(false);
                setManualText('');
                processVoice(text, 'text');
              }
            } else if (e.key === 'Escape') {
              setIsManualTyping(false);
            }
          }}
          autoFocus
          placeholder="Escribí los cambios para la IA..."
          className="admin-voice-manual-input w-full bg-transparent text-xs text-slate-800 dark:text-dm-100 outline-none min-w-0 placeholder:text-slate-400 dark:placeholder:text-dm-400"
        />
        <button
          type="button"
          onClick={() => {
            if (manualText.trim()) {
              const text = manualText.trim();
              setIsManualTyping(false);
              setManualText('');
              processVoice(text, 'text');
            }
          }}
          className="admin-voice-manual-submit inline-flex items-center gap-1 rounded-lg bg-accent-500 hover:bg-accent-600 text-white px-2 py-1 text-xs font-semibold shadow-xs cursor-pointer transition active:scale-95 shrink-0"
          title="Enviar orden a la IA"
          aria-label="Cargar orden"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>Cargar</span>
        </button>
        <button
          type="button"
          onClick={() => { setIsManualTyping(false); }}
          className="rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-dm-200 transition cursor-pointer shrink-0"
          title="Cancelar escritura manual"
          aria-label="Cancelar"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  // 4. Estado: Feedback transitorio (Error o sin datos detectados)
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

  // 5. Estado: Inactivo (Idle con micrófono principal y acceso alternativo a texto)
  return (
    <div className={`inline-flex flex-wrap items-center gap-1.5 w-full sm:w-auto ${className}`}>
      <button
        type="button"
        onClick={handleClickStart}
        className="inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 rounded-xl border px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 text-slate-700 dark:text-dm-200 hover:bg-slate-50 dark:hover:bg-dm-800 shadow-xs flex-1 sm:flex-initial"
        title="Cargar o modificar datos por voz con IA"
      >
        <Mic className="w-4 h-4 text-accent-500 shrink-0" />
        <span>{label}</span>
      </button>
      <button
        type="button"
        onClick={() => { setIsManualTyping(true); }}
        className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-2.5 py-1.5 sm:py-2 text-slate-500 hover:text-slate-800 dark:text-dm-300 dark:hover:text-white shadow-xs transition cursor-pointer shrink-0"
        title="Escribir orden para la IA por texto"
        aria-label="Escribir orden para la IA"
      >
        <Edit2 className="w-3.5 h-3.5" />
      </button>
      {assistantAnswer && <p className="basis-full text-sm text-slate-700 dark:text-dm-200" role="status">{assistantAnswer}</p>}
    </div>
  );
}
