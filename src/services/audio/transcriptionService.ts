import { readAudioError } from './audioError.js';
import { getAdminSession } from '../../lib/adminAuth.js';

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
export type TranscriptionOptions = { signal?: AbortSignal; prompt?: string; context?: 'admin' };
type RemoteOptions = { endpoint?: string; provider?: string };
type SpeechOptions = { lang?: string };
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
  startListening(callbacks: SpeechCallbacks): unknown;
  stopListening(): void;
  abortListening(): void;
}
export interface TranscriptionService {
  transcribe(audio: Blob, options?: TranscriptionOptions): Promise<string>;
  getWebSpeech?(): LiveTranscription | null;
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

    options.signal?.throwIfAborted();
    const base64Audio = await blobToBase64(audioBlob);
    options.signal?.throwIfAborted();
    if (!base64Audio) return '';

    const controller = new AbortController();
    const abort = () => controller.abort(options.signal?.reason);
    options.signal?.addEventListener('abort', abort, { once: true });
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(options.context === 'admin' && {
          Authorization: `Bearer ${getAdminSession()?.token ?? ''}`,
        }) },
        signal: controller.signal,
        body: JSON.stringify({
          audio: base64Audio,
          mimeType: audioBlob.type || 'audio/webm',
          prompt: options.prompt,
          provider: this.provider,
          ...(options.context && { context: options.context }),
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
        return '';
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
function collapseAdjacentPhrases(text: string) {
  if (!text) return '';
  const words = text.split(/\s+/);
  if (words.length < 4) return text;

  for (let len = Math.floor(words.length / 2); len >= 2; len--) {
    for (let start = 0; start <= words.length - 2 * len; start++) {
      const phrase1 = words.slice(start, start + len).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase()).join(' ');
      const phrase2 = words.slice(start + len, start + 2 * len).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase()).join(' ');
      if (phrase1 && phrase1 === phrase2) {
        words.splice(start + len, len);
        return collapseAdjacentPhrases(words.join(' '));
      }
    }
  }
  return words.join(' ');
}

/**
 * Sanea texto de voz eliminando repeticiones inmediatas a nivel de frase y palabra.
 */
function sanitizeSpeechText(text: string) {
  if (!text) return '';
  return collapseAdjacentWords(collapseAdjacentPhrases(text.trim()));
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
  const maxOverlap = Math.min(words1.length, words2.length);

  for (let k = maxOverlap; k >= 1; k--) {
    const tail = words1.slice(-k).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase()).join(' ');
    const head = words2.slice(0, k).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase()).join(' ');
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
  recognition: BrowserSpeechRecognition | null;
  isListeningActive: boolean;
  accumulatedTranscript: string;

  constructor(options: SpeechOptions = {}) {
    this.lang = options.lang || 'es-AR';
    this.recognition = null;
    this.isListeningActive = false;
    this.accumulatedTranscript = '';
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
  startListening({ onTranscript, onError, onStart, onAudioStart, onSpeechStart, onSpeechEnd }: SpeechCallbacks): BrowserSpeechRecognition | null {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return null;

    // Asegurar que cualquier sesión previa quede cancelada y sin listeners residuales
    this.stopListening();
    this.isListeningActive = true;
    this.accumulatedTranscript = '';

    return this._initSession({ onTranscript, onError, onStart, onAudioStart, onSpeechStart, onSpeechEnd });
  }

  _initSession({ onTranscript, onError, onStart, onAudioStart, onSpeechStart, onSpeechEnd }: SpeechCallbacks): BrowserSpeechRecognition | null {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition || !this.isListeningActive) return null;

    try {
      const recognition = new SpeechRecognition();
      this.recognition = recognition;
      const browserLang = (typeof navigator !== 'undefined' && navigator.language) || 'es-AR';
      recognition.lang = browserLang.startsWith('es') ? browserLang : 'es-AR';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let sessionFinal = '';

      recognition.onstart = () => {
        onStart?.();
      };

      recognition.onaudiostart = () => {
        onAudioStart?.();
      };

      recognition.onspeechstart = () => onSpeechStart?.();
      recognition.onspeechend = () => onSpeechEnd?.();

      recognition.onresult = (event) => {
        let interimTranscript = '';
        let combinedFinal = '';

        for (let i = 0; i < event.results.length; ++i) {
          const res = event.results[i];
          const part = res[0]?.transcript ? res[0].transcript.trim() : '';
          if (!part) continue;

          if (res.isFinal) {
            combinedFinal = mergeSpeechParts(combinedFinal, part);
          } else {
            interimTranscript = mergeSpeechParts(interimTranscript, part);
          }
        }

        sessionFinal = combinedFinal;

        const totalFinal = sanitizeSpeechText(
          mergeSpeechParts(this.accumulatedTranscript, sessionFinal)
        );

        let fullSpeech = totalFinal;
        if (interimTranscript) {
          // Para resultados parciales ultra-rápidos (0-1ms), colapsar palabras duplicadas contiguas sin el bucle recursivo cuadrático
          fullSpeech = collapseAdjacentWords(
            mergeSpeechParts(totalFinal, interimTranscript)
          );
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
        onError?.(event);
      };

      recognition.onend = () => {
        onSpeechEnd?.();
        // Si sigue activo el puntero a esta misma instancia, guardar sesión y reiniciar para mantener escucha continua
        if (this.isListeningActive && this.recognition === recognition) {
          if (sessionFinal) {
            this.accumulatedTranscript = sanitizeSpeechText(
              mergeSpeechParts(this.accumulatedTranscript, sessionFinal)
            );
            sessionFinal = '';
          }
          try {
            this._initSession({ onTranscript, onError, onStart, onAudioStart, onSpeechStart, onSpeechEnd });
          } catch (_) {}
        }
      };

      recognition.start();
      return recognition;
    } catch (err) {
      onError?.(err);
      return null;
    }
  }

  stopListening() {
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
 * el respaldo infalible de la IA de Gemini en el backend para precisión total.
 */
class HybridTranscriptionStrategy implements TranscriptionService {
  readonly remoteStrategy: RemoteAITranscriptionStrategy;
  readonly webSpeechStrategy: WebSpeechTranscriptionStrategy;

  constructor(options: { remote?: RemoteOptions; speech?: SpeechOptions } = {}) {
    this.remoteStrategy = new RemoteAITranscriptionStrategy(options.remote);
    this.webSpeechStrategy = new WebSpeechTranscriptionStrategy(options.speech);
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
  getWebSpeech() {
    return this.webSpeechStrategy;
  }

  /**
   * Live streaming recognition contract (LiveSpeechRecognizer)
   */
  startListening(callbacks: SpeechCallbacks) {
    return this.webSpeechStrategy.startListening(callbacks);
  }

  stopListening() {
    return this.webSpeechStrategy.stopListening();
  }

  abortListening() {
    return this.webSpeechStrategy.abortListening();
  }
}

// Instancia singleton predeterminada
export const defaultTranscriptionService = new HybridTranscriptionStrategy();
