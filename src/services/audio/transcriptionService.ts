import { readAudioError } from './audioError.js';
import { getAdminSession } from '../../lib/adminAuth.js';
import { MAX_AUDIO_BYTES } from '../../../shared/mediaTransport.js';

/**
 * TranscriptionService - Servicio de Transcripción de Audio (SOLID: SRP, OCP, DIP / GRASP: Polimorfismo).
 * 
 * Principio Open/Closed (OCP):
 * Abierto a extensión mediante estrategias polimórficas (Remote AI, WebSpeech, Local Whisper, etc.)
 * y cerrado a modificación. Cualquier componente puede consumir transcripciones sin acoplarse
 * a la implementación concreta.
 */

/**
 * Convierte un Blob de audio a string Base64.
 * @param {Blob} blob
 * @returns {Promise<string>}
 */
async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = (reader.result || '').toString();
      const base64 = result.split(',')[1] || '';
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Estrategia de Transcripción Remota con IA (Gemini Flash vía API Serverless).
 */
export type TranscriptionOptions = { signal?: AbortSignal; context?: 'admin'; preview?: boolean; vocabulary?: string };
type RemoteOptions = { endpoint?: string; provider?: string };
type SpeechOptions = { lang?: string; preserveWords?: boolean };
type SpeechMetadata = { isFinal: boolean; finalTranscript: string; interimTranscript: string };
interface SpeechCallbacks {
  onTranscript?: (text: string, metadata?: SpeechMetadata) => void;
  onError?: (error: unknown) => void;
  onStart?: () => void;
  onAudioStart?: () => void;
  onSpeechStart?: () => void;
  onSpeechEnd?: () => void;
}
export interface LiveTranscription {
  startListening(callbacks: SpeechCallbacks, track?: MediaStreamTrack): unknown;
  stopListening(): void;
  abortListening(): void;
}
export interface TranscriptionService {
  transcribe(audio: Blob, options?: TranscriptionOptions): Promise<string>;
  supportsLive?(): boolean;
  getWebSpeech?(options?: SpeechOptions): LiveTranscription | null;
}

class RemoteAITranscriptionStrategy {
  readonly endpoint: string;
  readonly provider: string;

  constructor(options: RemoteOptions = {}) {
    this.endpoint = options.endpoint || '/api/transcribe';
    this.provider = options.provider || 'gemini';
  }

  /**
   * Transcribe un Blob de audio enviándolo a la API de Centronea.
   * @param {Blob} audioBlob
   * @param {Object} [options]
   * @returns {Promise<string>}
   */
  async transcribe(audioBlob: Blob, options: TranscriptionOptions = {}) {
    // Si el audio es menor a 1800 bytes, solo contiene cabeceras WebM/MP4 sin voz hablada inteligible
    if (!audioBlob || audioBlob.size < 1800) {
      return '';
    }
    if (audioBlob.size > MAX_AUDIO_BYTES) throw new Error('La grabación es muy larga. Probá con un dictado más corto.');

    options.signal?.throwIfAborted();
    const base64Audio = await blobToBase64(audioBlob);
    options.signal?.throwIfAborted();
    if (!base64Audio) return '';

    const controller = new AbortController();
    const abort = () => controller.abort(options.signal?.reason);
    options.signal?.addEventListener('abort', abort, { once: true });
    const timeoutId = setTimeout(() => controller.abort(), options.preview ? 10_000 : 25_000);

    try {
      const endpoint = options.preview ? `${this.endpoint}?preview=1` : this.endpoint;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(options.context === 'admin' && {
          Authorization: `Bearer ${getAdminSession()?.token ?? ''}`,
        }) },
        signal: controller.signal,
        body: JSON.stringify({
          audio: base64Audio,
          mimeType: audioBlob.type.split(';')[0].trim() || 'audio/webm',
          provider: this.provider,
          ...(options.context && { context: options.context }),
          ...(options.context === 'admin' && options.vocabulary && { vocabulary: options.vocabulary }),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(errorData.error || `Error en transcripción (${response.status})`);
      }

      const data = await response.json() as { text?: string };
      return (data.text || '').trim();
    } catch (err) {
      if (options.signal?.aborted) throw err;
      if (readAudioError(err).name === 'AbortError') {
        console.warn('[RemoteAITranscriptionStrategy] Timeout de transcripción alcanzado.');
        throw new Error('La transcripción tardó demasiado. Intentá de nuevo.');
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
      options.signal?.removeEventListener('abort', abort);
    }
  }
}

/**
 * Colapsa palabras consecutivas idénticas producidas por ecos o repetición fonética del motor de voz.
 * Ej: "Qué Qué me me recomendás" -> "Qué me recomendás"
 */
function collapseAdjacentWords(text: string) {
  if (!text) return '';
  const words = text.split(/\s+/);
  const result: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const current = words[i];
    const prev = result[result.length - 1];
    if (!prev) {
      result.push(current);
      continue;
    }
    const normCurrent = current.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase();
    const normPrev = prev.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase();
    if (normCurrent && normCurrent === normPrev) {
      continue;
    }
    result.push(current);
  }
  return result.join(' ');
}

/**
 * Colapsa secuencias de frases repetidas inmediatamente contiguas.
 * Ej: "¿Qué me recomendás? ¿Qué me recomendás?" -> "¿Qué me recomendás?"
 */
const normalizeWord = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase();
const MAX_REPEATED_PHRASE = 12;

function collapseAdjacentPhrases(text: string) {
  if (!text) return '';
  const words = text.split(/\s+/);
  if (words.length < 4) return text;

  // Ventana acotada (≤12 palabras) y un presupuesto de trabajo: la versión
  // anterior comparaba todas las longitudes y se llamaba recursivamente en
  // cada resultado parcial del navegador, congelando el hilo en dictados largos.
  let work = 0;
  for (let i = 0; i < words.length - 1 && work < 2000;) {
    const maxLen = Math.min(MAX_REPEATED_PHRASE, Math.floor((words.length - i) / 2));
    work += maxLen;
    let matched = 0;
    for (let len = maxLen; len >= 2; len--) {
      const left = words.slice(i, i + len).map(normalizeWord).join(' ');
      const right = words.slice(i + len, i + 2 * len).map(normalizeWord).join(' ');
      if (left && left === right) { matched = len; break; }
    }
    if (matched) {
      words.splice(i + matched, matched);
      continue;
    }
    i += 1;
  }
  return words.join(' ');
}

let sanitizeCacheInput = '';
let sanitizeCacheOutput = '';

/**
 * Sanea texto de voz eliminando repeticiones inmediatas a nivel de frase y palabra.
 * Memoiza el último resultado: los eventos intermedios repiten el mismo texto final.
 */
function sanitizeSpeechText(text: string) {
  if (!text) return '';
  if (text === sanitizeCacheInput) return sanitizeCacheOutput;
  sanitizeCacheOutput = collapseAdjacentWords(collapseAdjacentPhrases(text.trim()));
  sanitizeCacheInput = text;
  return sanitizeCacheOutput;
}

/**
 * Fusiona de forma inteligente dos fragmentos de habla, detectando si uno es
 * extensión acumulativa, duplicado o si solapa en los bordes.
 */
function mergeSpeechParts(existing: string, incoming: string) {
  const str1 = (existing || '').trim();
  const str2 = (incoming || '').trim();
  if (!str1) return str2;
  if (!str2) return str1;

  const lower1 = str1.toLowerCase();
  const lower2 = str2.toLowerCase();

  // 1. Duplicado idéntico
  if (lower1 === lower2) return str1;

  // 2. Extensión acumulativa: str2 ya contiene a str1 desde el inicio (típico Android/Chrome)
  if (lower2.startsWith(lower1)) {
    return str2;
  }

  // 3. Inclusión: str1 ya contiene a str2
  if (lower1.startsWith(lower2)) {
    return str1;
  }

  // 4. Solapamiento de palabras en la frontera (sufijo de str1 coincide con prefijo de str2)
  const words1 = str1.split(/\s+/);
  const words2 = str2.split(/\s+/);
  // El solapamiento real ocurre en el borde: limitar la ventana evita O(n²)
  // en cada resultado parcial.
  const maxOverlap = Math.min(MAX_REPEATED_PHRASE, words1.length, words2.length);

  for (let k = maxOverlap; k >= 1; k--) {
    const tail = words1.slice(-k).map(normalizeWord).join(' ');
    const head = words2.slice(0, k).map(normalizeWord).join(' ');
    if (tail && tail === head) {
      const nonOverlapping = words2.slice(k).join(' ');
      return nonOverlapping ? `${str1} ${nonOverlapping}` : str1;
    }
  }

  // 5. Segmentos independientes consecutivos
  return `${str1} ${str2}`;
}

/**
 * Estrategia de Reconocimiento de Voz Nativo del Navegador (Web Speech API).
 */
export class WebSpeechTranscriptionStrategy implements LiveTranscription {
  readonly lang: string;
  private readonly preserveWords: boolean;
  recognition: BrowserSpeechRecognition | null;
  isListeningActive: boolean;
  accumulatedTranscript: string;
  consecutiveErrors: number;
  restartTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: SpeechOptions = {}) {
    this.lang = options.lang || 'es-AR';
    this.preserveWords = options.preserveWords ?? false;
    this.recognition = null;
    this.isListeningActive = false;
    this.accumulatedTranscript = '';
    this.consecutiveErrors = 0;
  }

  static isSupported() {
    return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  /**
   * Inicia el reconocimiento en vivo continuo con callbacks de eventos.
   * @param {Object} callbacks
   * @param {(text: string, metadata?: Object) => void} callbacks.onTranscript
   * @param {(error: unknown) => void} [callbacks.onError]
   * @param {() => void} [callbacks.onStart]
   * @param {() => void} [callbacks.onAudioStart]
   * @param {() => void} [callbacks.onSpeechStart]
   * @param {() => void} [callbacks.onSpeechEnd]
   */
  startListening(callbacks: SpeechCallbacks, track?: MediaStreamTrack): BrowserSpeechRecognition | null {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return null;

    // Asegurar que cualquier sesión previa quede cancelada y sin listeners residuales
    this.stopListening();
    this.isListeningActive = true;
    this.accumulatedTranscript = '';
    this.consecutiveErrors = 0;

    return this._initSession(callbacks, track);
  }

  _initSession({ onTranscript, onError, onStart, onAudioStart, onSpeechStart, onSpeechEnd }: SpeechCallbacks, track?: MediaStreamTrack): BrowserSpeechRecognition | null {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition || !this.isListeningActive) return null;

    try {
      const recognition = new SpeechRecognition();
      this.recognition = recognition;
      const browserLang = (typeof navigator !== 'undefined' && navigator.language) || 'es-AR';
      recognition.lang = this.preserveWords ? this.lang : browserLang.startsWith('es') ? browserLang : 'es-AR';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let sessionFinal = '';
      const merge = this.preserveWords ? (left: string, right: string) => [left, right].filter(Boolean).join(' ') : mergeSpeechParts;
      const clean = this.preserveWords ? (text: string) => text.trim() : sanitizeSpeechText;

      recognition.onstart = () => {
        onStart?.();
      };

      recognition.onaudiostart = () => {
        onAudioStart?.();
      };

      recognition.onspeechstart = () => onSpeechStart?.();
      recognition.onspeechend = () => onSpeechEnd?.();

      recognition.onresult = (event) => {
        this.consecutiveErrors = 0;
        let interimTranscript = '';
        let combinedFinal = '';

        for (let i = 0; i < event.results.length; ++i) {
          const res = event.results[i];
          const part = res[0]?.transcript ? res[0].transcript.trim() : '';
          if (!part) continue;

          if (res.isFinal) {
            combinedFinal = merge(combinedFinal, part);
          } else {
            interimTranscript = merge(interimTranscript, part);
          }
        }

        sessionFinal = combinedFinal;

        const totalFinal = clean(merge(this.accumulatedTranscript, sessionFinal));

        let fullSpeech = totalFinal;
        if (interimTranscript) {
          // Para resultados parciales ultra-rápidos (0-1ms), colapsar palabras duplicadas contiguas sin el bucle recursivo cuadrático
          const spoken = merge(totalFinal, interimTranscript);
          fullSpeech = this.preserveWords ? spoken : collapseAdjacentWords(spoken);
        }

        if (fullSpeech) {
          onTranscript?.(fullSpeech, {
            isFinal: Boolean(totalFinal && !interimTranscript),
            finalTranscript: totalFinal,
            interimTranscript,
          });
        }
      };

      recognition.onerror = (event) => {
        // 'no-speech' es común cuando no se habla de inmediato; no debe considerarse un error fatal
        if (event?.error === 'no-speech') {
          return;
        }
        // Brave y algunos navegadores embebidos no tienen servicio de voz:
        // reiniciar indefinidamente sólo consume CPU y batería. Desistimos
        // tras varios errores seguidos y dejamos que la IA transcriba el audio.
        if (event?.error === 'network' || event?.error === 'service-not-allowed') {
          this.consecutiveErrors += 1;
          if (this.consecutiveErrors >= 3) this.isListeningActive = false;
        }
        onError?.(event);
      };

      recognition.onend = () => {
        onSpeechEnd?.();
        // Si sigue activo el puntero a esta misma instancia, guardar sesión y reiniciar
        // para mantener escucha continua.
        if (!this.isListeningActive || this.recognition !== recognition) return;
        if (sessionFinal) {
          this.accumulatedTranscript = clean(merge(this.accumulatedTranscript, sessionFinal));
          sessionFinal = '';
        }
        // Reiniciar en el mismo tick provoca InvalidStateError en Chrome y deja
        // la sesión "viva" pero sin resultados (por eso no se escribía en vivo).
        if (this.restartTimer) return;
        this.restartTimer = setTimeout(() => {
          this.restartTimer = null;
          if (!this.isListeningActive || this.recognition !== recognition) return;
          this._initSession({ onTranscript, onError, onStart, onAudioStart, onSpeechStart, onSpeechEnd }, track);
        }, this.consecutiveErrors > 0 ? 800 : 250);
      };

      if (track?.readyState === 'live') {
        try { recognition.start(track); } catch { recognition.start(); }
      } else {
        recognition.start();
      }
      return recognition;
    } catch (err) {
      // Sin un reinicio válido, no dejar la sesión "activa" en un callejón sin
      // salida: la IA igual transcribe el audio grabado al detener.
      this.isListeningActive = false;
      onError?.(err);
      return null;
    }
  }

  private clearRestartTimer() {
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  stopListening() {
    this.clearRestartTimer();
    this.isListeningActive = false;
    this.accumulatedTranscript = '';
    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      // Desvincular listeners para evitar que callbacks demorados del navegador emitan texto residual
      rec.onspeechstart = null;
      rec.onspeechend = null;
      rec.onstart = null;
      rec.onaudiostart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {}
    }
  }

  abortListening() {
    this.clearRestartTimer();
    this.isListeningActive = false;
    this.accumulatedTranscript = '';
    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      rec.onspeechstart = null;
      rec.onspeechend = null;
      rec.onstart = null;
      rec.onaudiostart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {}
    }
  }
}

/**
 * Estrategia Híbrida Inteligente (Composite / High Cohesion).
 * Combina dictado instantáneo en vivo (cuando el navegador lo soporta) con
 * la transcripción de audio del servidor.
 */
class HybridTranscriptionStrategy implements TranscriptionService {
  readonly remoteStrategy: RemoteAITranscriptionStrategy;
  readonly speechOptions?: SpeechOptions;

  constructor(options: { remote?: RemoteOptions; speech?: SpeechOptions } = {}) {
    this.remoteStrategy = new RemoteAITranscriptionStrategy(options.remote);
    this.speechOptions = options.speech;
  }

  /**
   * Batch transcription contract (AudioTranscriber)
   */
  async transcribe(audioBlob: Blob, options: TranscriptionOptions = {}) {
    return await this.remoteStrategy.transcribe(audioBlob, options);
  }

  /**
   * Obtiene la estrategia WebSpeech subyacente
   */
  getWebSpeech(options?: SpeechOptions) {
    return this.supportsLive() ? new WebSpeechTranscriptionStrategy({ ...this.speechOptions, ...options }) : null;
  }

  supportsLive() {
    return WebSpeechTranscriptionStrategy.isSupported();
  }
}

// Instancia singleton predeterminada
export const defaultTranscriptionService = new HybridTranscriptionStrategy();
