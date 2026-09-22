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
export async function blobToBase64(blob) {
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
export class RemoteAITranscriptionStrategy {
  constructor(options = {}) {
    this.endpoint = options.endpoint || '/api/transcribe';
    this.provider = options.provider || 'gemini';
  }

  /**
   * Transcribe un Blob de audio enviándolo a la API de Centronea.
   * @param {Blob} audioBlob
   * @param {Object} [options]
   * @returns {Promise<string>}
   */
  async transcribe(audioBlob, options = {}) {
    // Si el audio es menor a 1800 bytes, solo contiene cabeceras WebM/MP4 sin voz hablada inteligible
    if (!audioBlob || audioBlob.size < 1800) {
      return '';
    }

    const base64Audio = await blobToBase64(audioBlob);
    if (!base64Audio) return '';

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          audio: base64Audio,
          mimeType: audioBlob.type || 'audio/webm',
          prompt: options.prompt,
          provider: this.provider,
        }),
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Error en transcripción (${response.status})`);
      }

      const data = await response.json();
      return (data.text || '').trim();
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        console.warn('[RemoteAITranscriptionStrategy] Timeout de transcripción alcanzado.');
        return '';
      }
      throw err;
    }
  }
}

/**
 * Estrategia de Reconocimiento de Voz Nativo del Navegador (Web Speech API).
 */
export class WebSpeechTranscriptionStrategy {
  constructor(options = {}) {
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
   * @param {(error: any) => void} [callbacks.onError]
   */
  startListening({ onTranscript, onError }) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return null;

    // Asegurar que cualquier sesión previa quede cancelada y sin listeners residuales
    this.stopListening();
    this.isListeningActive = true;
    this.accumulatedTranscript = '';

    return this._initSession({ onTranscript, onError });
  }

  _initSession({ onTranscript, onError }) {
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

      recognition.onresult = (event) => {
        let interimTranscript = '';
        sessionFinal = '';
        for (let i = 0; i < event.results.length; ++i) {
          const res = event.results[i];
          if (res.isFinal) {
            sessionFinal += (sessionFinal ? ' ' : '') + res[0].transcript.trim();
          } else {
            interimTranscript += (interimTranscript ? ' ' : '') + res[0].transcript.trim();
          }
        }

        const totalFinal = [this.accumulatedTranscript, sessionFinal].filter(Boolean).join(' ').trim();
        const fullSpeech = [totalFinal, interimTranscript].filter(Boolean).join(' ').trim();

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
        // Si sigue activo el puntero a esta misma instancia, guardar sesión y reiniciar para mantener escucha continua
        if (this.isListeningActive && this.recognition === recognition) {
          if (sessionFinal) {
            this.accumulatedTranscript = [this.accumulatedTranscript, sessionFinal].filter(Boolean).join(' ').trim();
            sessionFinal = '';
          }
          try {
            this._initSession({ onTranscript, onError });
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
export class HybridTranscriptionStrategy {
  constructor(options = {}) {
    this.remoteStrategy = new RemoteAITranscriptionStrategy(options.remote);
    this.webSpeechStrategy = new WebSpeechTranscriptionStrategy(options.speech);
  }

  /**
   * Batch transcription contract (AudioTranscriber)
   */
  async transcribe(audioBlob, options = {}) {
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
  startListening(callbacks) {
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
export const remoteAITranscriptionService = new RemoteAITranscriptionStrategy();
